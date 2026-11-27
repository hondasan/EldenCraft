import {
  BOSS_PROGRESSION_ORDER,
  RUIN_CONFIGS,
  type RuinKind,
  SMALL_RUIN_GRID_SIZE,
  TREASURE_SHRINE_GRID_SIZE,
} from "../../definitions/structures.ts";

export interface RuinLocation {
  key: string;
  kind: RuinKind;
  nameJa: string;
  x: number;
  z: number;
  bossId?: string;
}

const EXPLORATION_RUIN_KINDS: readonly RuinKind[] = [
  "small_ruin",
  "erdtree_church",
  "sorcerer_tower",
  "evergaol",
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

function getNearestExplorationTargetInRange(
  seed: number,
  x: number,
  z: number,
  smallCellRadius: number,
  shrineCellRadius: number,
  excludeKeys?: Set<string>
): RuinLocation | null {
  let best: RuinLocation | null = null;
  let bestDistSq = Infinity;

  const centerSmallCx = Math.floor(x / SMALL_RUIN_GRID_SIZE);
  const centerSmallCz = Math.floor(z / SMALL_RUIN_GRID_SIZE);
  for (let cx = centerSmallCx - smallCellRadius; cx <= centerSmallCx + smallCellRadius; cx++) {
    for (let cz = centerSmallCz - smallCellRadius; cz <= centerSmallCz + smallCellRadius; cz++) {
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

  const centerShrineCx = Math.floor(x / TREASURE_SHRINE_GRID_SIZE);
  const centerShrineCz = Math.floor(z / TREASURE_SHRINE_GRID_SIZE);
  for (let cx = centerShrineCx - shrineCellRadius; cx <= centerShrineCx + shrineCellRadius; cx++) {
    for (let cz = centerShrineCz - shrineCellRadius; cz <= centerShrineCz + shrineCellRadius; cz++) {
      const candidate = getTreasureShrineAtCell(seed, cx, cz);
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
  const totalBosses = BOSS_PROGRESSION_ORDER.length;

  BOSS_PROGRESSION_ORDER.forEach((kind, index) => {
    const cfg = RUIN_CONFIGS[kind];
    const minDist = cfg.minSpawnDistance ?? 240;
    const maxDist = cfg.maxSpawnDistance ?? 340;
    const pad = Math.min(4, (maxDist - minDist) * 0.15);

    const hDist = hashUint32(seed, index * 31 + 7, 911);
    const hAngle = hashUint32(seed, index * 53 + 13, 1777);

    const dist = minDist + pad + toUnitFloat(hDist) * (maxDist - minDist - pad * 2);
    const angleJitter = (toUnitFloat(hAngle) - 0.5) * 0.5;
    const angle = baseAngle + index * ((Math.PI * 2) / totalBosses) + angleJitter;

    let x = Math.round(Math.cos(angle) * dist);
    let z = Math.round(Math.sin(angle) * dist);

    // 整数丸めによる距離帯逸脱を防止
    const actualDist = Math.hypot(x, z);
    if (actualDist < minDist || actualDist > maxDist) {
      const clampedDist = Math.max(minDist + 1, Math.min(maxDist - 1, actualDist));
      const scale = clampedDist / (actualDist || 1);
      x = Math.round(x * scale);
      z = Math.round(z * scale);
    }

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
  const hKind = hashUint32(seed, cx * 48271 + 11, cz * 69621 + 29);

  const offsetX = padding + Math.floor(toUnitFloat(hx) * usableSpan);
  const offsetZ = padding + Math.floor(toUnitFloat(hz) * usableSpan);
  const kind = EXPLORATION_RUIN_KINDS[hKind % EXPLORATION_RUIN_KINDS.length];

  return {
    key: `small_${cx}_${cz}`,
    kind,
    nameJa: RUIN_CONFIGS[kind].nameJa,
    x: cx * SMALL_RUIN_GRID_SIZE + offsetX,
    z: cz * SMALL_RUIN_GRID_SIZE + offsetZ,
  };
}

export function getTreasureShrineAtCell(seed: number, cx: number, cz: number): RuinLocation {
  const padding = 24;
  const usableSpan = TREASURE_SHRINE_GRID_SIZE - padding * 2;

  const hx = hashUint32(seed, cx * 514229 + 71, cz * 317811 + 43);
  const hz = hashUint32(seed, cx * 613567 + 97, cz * 433494437 + 19);

  let offsetX = padding + Math.floor(toUnitFloat(hx) * usableSpan);
  let offsetZ = padding + Math.floor(toUnitFloat(hz) * usableSpan);

  let x = cx * TREASURE_SHRINE_GRID_SIZE + offsetX;
  let z = cz * TREASURE_SHRINE_GRID_SIZE + offsetZ;

  // 近隣の探索構造物と重なりそうな場合のみセル内で位置をオフセット調整
  const nearSmallCx = Math.floor(x / SMALL_RUIN_GRID_SIZE);
  const nearSmallCz = Math.floor(z / SMALL_RUIN_GRID_SIZE);
  const nearbySmall = getSmallRuinAtCell(seed, nearSmallCx, nearSmallCz);
  if (Math.hypot(x - nearbySmall.x, z - nearbySmall.z) < 22) {
    offsetX = padding + ((offsetX - padding + 44) % usableSpan);
    offsetZ = padding + ((offsetZ - padding + 44) % usableSpan);
    x = cx * TREASURE_SHRINE_GRID_SIZE + offsetX;
    z = cz * TREASURE_SHRINE_GRID_SIZE + offsetZ;
  }

  return {
    key: `shrine_${cx}_${cz}`,
    kind: "treasure_shrine",
    nameJa: RUIN_CONFIGS.treasure_shrine.nameJa,
    x,
    z,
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

  const minSmallCx = Math.floor((x - radius) / SMALL_RUIN_GRID_SIZE);
  const maxSmallCx = Math.floor((x + radius) / SMALL_RUIN_GRID_SIZE);
  const minSmallCz = Math.floor((z - radius) / SMALL_RUIN_GRID_SIZE);
  const maxSmallCz = Math.floor((z + radius) / SMALL_RUIN_GRID_SIZE);

  for (let cx = minSmallCx; cx <= maxSmallCx; cx++) {
    for (let cz = minSmallCz; cz <= maxSmallCz; cz++) {
      const small = getSmallRuinAtCell(seed, cx, cz);
      const dx = small.x - x;
      const dz = small.z - z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        ruins.push({ ruin: small, distSq });
      }
    }
  }

  const minShrineCx = Math.floor((x - radius) / TREASURE_SHRINE_GRID_SIZE);
  const maxShrineCx = Math.floor((x + radius) / TREASURE_SHRINE_GRID_SIZE);
  const minShrineCz = Math.floor((z - radius) / TREASURE_SHRINE_GRID_SIZE);
  const maxShrineCz = Math.floor((z + radius) / TREASURE_SHRINE_GRID_SIZE);

  for (let cx = minShrineCx; cx <= maxShrineCx; cx++) {
    for (let cz = minShrineCz; cz <= maxShrineCz; cz++) {
      const shrine = getTreasureShrineAtCell(seed, cx, cz);
      const dx = shrine.x - x;
      const dz = shrine.z - z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        ruins.push({ ruin: shrine, distSq });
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
    return getNearestExplorationTargetInRange(seed, x, z, 2, 3) ?? getTreasureShrineAtCell(seed, 0, 0);
  }

  const generatedSet = new Set(generatedRuins);
  const ungenerated = getNearestExplorationTargetInRange(seed, x, z, 4, 6, generatedSet);
  if (ungenerated) return ungenerated;

  return getNearestExplorationTargetInRange(seed, x, z, 2, 3) ?? getTreasureShrineAtCell(seed, 0, 0);
}
