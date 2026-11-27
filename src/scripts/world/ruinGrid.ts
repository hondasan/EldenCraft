import { RUIN_CONFIGS, type RuinKind, SMALL_RUIN_GRID_SIZE } from "../../definitions/structures.ts";

export interface RuinLocation {
  key: string;
  kind: RuinKind;
  nameJa: string;
  x: number;
  z: number;
  bossId?: string;
}

const BOSS_PROGRESSION_ORDER: readonly RuinKind[] = [
  "stormveil_gate",
  "farum_azula",
  "erdtree_sanctuary",
];

function hashUint32(seed: number, a: number, b: number): number {
  let h = (Math.trunc(seed) ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (Math.trunc(a) >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (Math.trunc(b) >>> 0), 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x27d4eb2d) >>> 0;
  h ^= h >>> 15;
  return h >>> 0;
}

function toUnitFloat(hash: number): number {
  return (hash >>> 0) / 4294967296;
}

function isBossDefeated(defeatedBosses: string[], bossId: string): boolean {
  const shortId = bossId.replace(/^elden:/, "");
  return defeatedBosses.includes(bossId) || defeatedBosses.includes(shortId);
}

function getNearestSmallRuinInRange(
  seed: number,
  x: number,
  z: number,
  cellRadius: number,
  excludeKeys?: Set<string>
): RuinLocation | null {
  const centerCx = Math.floor(x / SMALL_RUIN_GRID_SIZE);
  const centerCz = Math.floor(z / SMALL_RUIN_GRID_SIZE);
  let best: RuinLocation | null = null;
  let bestDistSq = Infinity;

  for (let cx = centerCx - cellRadius; cx <= centerCx + cellRadius; cx++) {
    for (let cz = centerCz - cellRadius; cz <= centerCz + cellRadius; cz++) {
      const candidate = getSmallRuinAtCell(seed, cx, cz);
      if (excludeKeys && excludeKeys.has(candidate.key)) continue;
      const dx = candidate.x - x;
      const dz = candidate.z - z;
      const distSq = dx * dx + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = candidate;
      }
    }
  }
  return best;
}

export function getBossRuinLocations(seed: number): RuinLocation[] {
  const baseAngle = toUnitFloat(hashUint32(seed, 101, 202)) * Math.PI * 2;
  const results: RuinLocation[] = [];

  BOSS_PROGRESSION_ORDER.forEach((kind, index) => {
    const cfg = RUIN_CONFIGS[kind];
    const minDist = cfg.minSpawnDistance ?? 400;
    const maxDist = cfg.maxSpawnDistance ?? 500;
    const pad = Math.min(2, (maxDist - minDist) * 0.25);

    const hDist = hashUint32(seed, index * 31 + 7, 911);
    const hAngle = hashUint32(seed, index * 53 + 13, 1777);

    const dist = minDist + pad + toUnitFloat(hDist) * (maxDist - minDist - pad * 2);
    const angleJitter = (toUnitFloat(hAngle) - 0.5) * 0.7;
    const angle = baseAngle + index * ((Math.PI * 2) / 3) + angleJitter;

    const x = Math.round(Math.cos(angle) * dist);
    const z = Math.round(Math.sin(angle) * dist);

    results.push({
      key: kind,
      kind,
      nameJa: cfg.nameJa,
      x,
      z,
      bossId: cfg.bossId,
    });
  });

  return results;
}

export function getSmallRuinAtCell(seed: number, cx: number, cz: number): RuinLocation {
  const padding = 40;
  const usableSpan = SMALL_RUIN_GRID_SIZE - padding * 2;

  const hx = hashUint32(seed, cx * 73856093, cz * 19349663);
  const hz = hashUint32(seed, cx * 83492791 + 17, cz * 297121507 + 31);

  const offsetX = padding + Math.floor(toUnitFloat(hx) * usableSpan);
  const offsetZ = padding + Math.floor(toUnitFloat(hz) * usableSpan);

  return {
    key: `small_${cx}_${cz}`,
    kind: "small_ruin",
    nameJa: RUIN_CONFIGS.small_ruin.nameJa,
    x: cx * SMALL_RUIN_GRID_SIZE + offsetX,
    z: cz * SMALL_RUIN_GRID_SIZE + offsetZ,
  };
}

export function getNearbyRuins(seed: number, x: number, z: number, radius: number): RuinLocation[] {
  const radiusSq = radius * radius;
  const ruins: Array<{ ruin: RuinLocation; distSq: number }> = [];

  for (const bossRuin of getBossRuinLocations(seed)) {
    const dx = bossRuin.x - x;
    const dz = bossRuin.z - z;
    const distSq = dx * dx + dz * dz;
    if (distSq <= radiusSq) {
      ruins.push({ ruin: bossRuin, distSq });
    }
  }

  const minCx = Math.floor((x - radius) / SMALL_RUIN_GRID_SIZE);
  const maxCx = Math.floor((x + radius) / SMALL_RUIN_GRID_SIZE);
  const minCz = Math.floor((z - radius) / SMALL_RUIN_GRID_SIZE);
  const maxCz = Math.floor((z + radius) / SMALL_RUIN_GRID_SIZE);

  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cz = minCz; cz <= maxCz; cz++) {
      const small = getSmallRuinAtCell(seed, cx, cz);
      const dx = small.x - x;
      const dz = small.z - z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        ruins.push({ ruin: small, distSq });
      }
    }
  }

  ruins.sort((a, b) => a.distSq - b.distSq);
  return ruins.map((entry) => entry.ruin);
}

export function findGuidanceTarget(
  seed: number,
  x: number,
  z: number,
  defeatedBosses: string[],
  generatedRuins: string[],
  mode: "boss" | "small"
): RuinLocation {
  if (mode === "boss") {
    const bossRuins = getBossRuinLocations(seed);
    for (const bossRuin of bossRuins) {
      if (!bossRuin.bossId || !isBossDefeated(defeatedBosses, bossRuin.bossId)) {
        return bossRuin;
      }
    }
    return getNearestSmallRuinInRange(seed, x, z, 2) ?? getSmallRuinAtCell(seed, 0, 0);
  }

  const generatedSet = new Set(generatedRuins);
  const ungenerated = getNearestSmallRuinInRange(seed, x, z, 4, generatedSet);
  if (ungenerated) return ungenerated;

  return getNearestSmallRuinInRange(seed, x, z, 2) ?? getSmallRuinAtCell(seed, 0, 0);
}
