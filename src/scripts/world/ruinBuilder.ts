import { Block, Dimension, ItemStack, system, world } from "@minecraft/server";
import {
  type LootEntry,
  RUIN_CONFIGS,
  RUIN_TRIGGER_DISTANCE,
  SMALL_RUIN_LOOT_POOL,
} from "../../definitions/structures.ts";
import { getGeneratedRuins, getWorldSeed, markRuinGenerated } from "../core/storage.ts";
import { getNearbyRuins, type RuinLocation } from "./ruinGrid.ts";

const BLOCKS_PER_TICK_LIMIT = 150;
const queuedRuinKeys = new Set<string>();

interface BlockPlacement {
  dx: number;
  dy: number;
  dz: number;
  blockId: string;
}

interface GuardSpawn {
  dx: number;
  dy: number;
  dz: number;
  entityId: string;
}

interface RuinBlueprint {
  clearRadius: number;
  clearHeight: number;
  foundationDepth: number;
  placements: BlockPlacement[];
  chestOffset?: { dx: number; dy: number; dz: number };
  guards: GuardSpawn[];
}

function hashSeedKey(seed: number, key: string): number {
  let h = (Math.trunc(seed) ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isFoliageOrSoftBlock(typeId: string): boolean {
  return (
    typeId.includes("leaves") ||
    typeId.includes("log") ||
    typeId.includes("wood") ||
    typeId.includes("vine") ||
    typeId.includes("azalea") ||
    typeId.includes("bamboo") ||
    typeId.includes("snow_layer") ||
    typeId.includes("grass") ||
    typeId.includes("fern") ||
    typeId.includes("flower") ||
    typeId.includes("sapling") ||
    typeId.includes("mushroom") ||
    typeId.includes("ice")
  );
}

function sampleColumnSurfaceY(dimension: Dimension, x: number, z: number): number | undefined {
  const top = dimension.getTopmostBlock({ x, z });
  if (!top) return undefined;

  const minY = dimension.heightRange.min + 4;
  let y = top.y;
  let block: Block | undefined = top;

  while (y > minY && block) {
    if (block.isAir || block.isLiquid || isFoliageOrSoftBlock(block.typeId)) {
      // grass_block は地面そのものなので停止
      if (block.typeId === "minecraft:grass_block") break;
      y -= 1;
      block = dimension.getBlock({ x, z, y });
      continue;
    }
    break;
  }

  return y;
}

function detectSafeSurfaceY(dimension: Dimension, centerX: number, centerZ: number): number | undefined {
  const offsets: Array<[number, number]> = [
    [0, 0],
    [4, 0],
    [-4, 0],
    [0, 4],
    [0, -4],
  ];
  const samples: number[] = [];

  for (const [ox, oz] of offsets) {
    try {
      const y = sampleColumnSurfaceY(dimension, centerX + ox, centerZ + oz);
      if (typeof y === "number") samples.push(y);
    } catch {
      return undefined;
    }
  }

  if (samples.length === 0) return undefined;
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)];
  const minClamp = Math.max(dimension.heightRange.min + 10, 62);
  const maxClamp = dimension.heightRange.max - 28;
  return Math.max(minClamp, Math.min(maxClamp, median));
}

function pickWeightedLoot(rng: () => number, count: number): LootEntry[] {
  const pool = [...SMALL_RUIN_LOOT_POOL];
  const chosen: LootEntry[] = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = rng() * totalWeight;
    let pickedIndex = 0;

    for (let j = 0; j < pool.length; j++) {
      roll -= pool[j].weight;
      if (roll <= 0) {
        pickedIndex = j;
        break;
      }
    }

    chosen.push(pool[pickedIndex]);
    pool.splice(pickedIndex, 1);
  }

  return chosen;
}

function populateSmallRuinChest(
  dimension: Dimension,
  loc: { x: number; y: number; z: number },
  rng: () => number
): void {
  try {
    const chestBlock = dimension.getBlock(loc);
    if (!chestBlock) return;
    const invComp = chestBlock.getComponent("minecraft:inventory");
    const container = invComp?.container;
    if (!container) return;

    const itemCount = 2 + Math.floor(rng() * 3); // 2〜4個
    const entries = pickWeightedLoot(rng, itemCount);
    const usedSlots = new Set<number>();

    for (const entry of entries) {
      const stackSize =
        entry.minCount + Math.floor(rng() * (entry.maxCount - entry.minCount + 1));
      let slot = Math.floor(rng() * container.size);
      while (usedSlots.has(slot) && usedSlots.size < container.size) {
        slot = (slot + 1) % container.size;
      }
      usedSlots.add(slot);
      container.setItem(slot, new ItemStack(entry.itemId, stackSize));
    }
  } catch {
    // チャンク境界やインベントリ取得失敗は無視
  }
}

function pushColumn(
  placements: BlockPlacement[],
  dx: number,
  dz: number,
  fromY: number,
  toY: number,
  blockId: string
): void {
  for (let dy = fromY; dy <= toY; dy++) {
    placements.push({ dx, dy, dz, blockId });
  }
}

function buildSmallRuinBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.small_ruin.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      const roll = rng();
      let floorBlock = "minecraft:stone_bricks";
      if (roll < 0.28) floorBlock = "minecraft:mossy_stone_bricks";
      else if (roll < 0.45) floorBlock = "minecraft:cracked_stone_bricks";
      else if (roll < 0.62) floorBlock = "minecraft:mossy_cobblestone";
      else if (roll < 0.72) floorBlock = "minecraft:cobblestone";

      if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
        floorBlock = dx === 0 && dz === 0 ? "minecraft:chiseled_stone_bricks" : "minecraft:stone_bricks";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorBlock });
    }
  }

  // 崩れたアーチ2対（東西・南北の装飾）
  const archOffsets: Array<[number, number]> = [
    [-5, -2],
    [-5, 2],
    [5, -2],
    [5, 2],
  ];
  for (const [ax, az] of archOffsets) {
    const h = 3 + Math.floor(rng() * 2);
    pushColumn(placements, ax, az, 1, h, "minecraft:mossy_stone_bricks");
    if (h >= 4) {
      placements.push({ dx: ax, dy: h + 1, dz: az, blockId: "minecraft:chiseled_stone_bricks" });
    }
  }
  // 西側崩れアーチ梁
  for (let dz = -1; dz <= 1; dz++) {
    placements.push({ dx: -5, dy: 4, dz, blockId: dz === 0 ? "minecraft:cracked_stone_bricks" : "minecraft:stone_bricks" });
  }
  placements.push({ dx: -5, dy: 3, dz: 0, blockId: "minecraft:lantern" });
  placements.push({ dx: 5, dy: 4, dz: -2, blockId: "minecraft:lantern" });
  placements.push({ dx: 0, dy: 1, dz: -6, blockId: "minecraft:lantern" });

  // 崩れた外周壁
  for (let deg = 0; deg < 360; deg += 18) {
    if (deg > 150 && deg < 210) continue; // 正面開口
    const rad = (deg * Math.PI) / 180;
    const wx = Math.round(Math.cos(rad) * (radius - 0.5));
    const wz = Math.round(Math.sin(rad) * (radius - 0.5));
    const wallH = 1 + Math.floor(rng() * 3);
    pushColumn(placements, wx, wz, 1, wallH, rng() < 0.5 ? "minecraft:mossy_stone_bricks" : "minecraft:cracked_stone_bricks");
  }

  // 中央に祝福、傍らにトレハンチェスト
  placements.push({ dx: 0, dy: 1, dz: 0, blockId: "elden:site_of_grace" });
  const chestOffset = { dx: 2, dy: 1, dz: 2 };
  placements.push({ ...chestOffset, blockId: "minecraft:chest" });

  const guardCandidates = ["elden:banished_knight", "elden:cleanrot_knight", "elden:omenkiller"];
  const g1 = guardCandidates[Math.floor(rng() * 2)];
  const guards: GuardSpawn[] = [{ dx: -3, dy: 1, dz: 3, entityId: g1 }];
  if (rng() < 0.65) {
    guards.push({ dx: 3, dy: 1, dz: -3, entityId: guardCandidates[Math.floor(rng() * guardCandidates.length)] });
  }

  return {
    clearRadius: radius + 1,
    clearHeight: 7,
    foundationDepth: 4,
    placements,
    chestOffset,
    guards,
  };
}

function buildStormveilGateBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.stormveil_gate.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorBlock = "minecraft:deepslate_bricks";
      if (dist <= 3.2) {
        floorBlock = Math.abs(dx) <= 1 && Math.abs(dz) <= 1 ? "minecraft:chiseled_deepslate" : "minecraft:deepslate_tiles";
      } else if (Math.abs(dx) <= 2 && dz < 0) {
        floorBlock = "minecraft:deepslate_tiles";
      } else if (rng() < 0.32) {
        floorBlock = "minecraft:cracked_deepslate_bricks";
      } else if (rng() < 0.5) {
        floorBlock = "minecraft:cobbled_deepslate";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorBlock });
    }
  }

  // 円形外周の城壁と胸壁
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const wx = Math.round(Math.sin(rad) * radius);
    const wz = Math.round(-Math.cos(rad) * radius);
    if (wz < -10 && Math.abs(wx) <= 3) continue; // 南/北正面城門の開口
    const isPillar = deg % 45 === 0;
    const h = isPillar ? 6 : deg % 10 === 0 ? 4 : 3;
    pushColumn(
      placements,
      wx,
      wz,
      1,
      h,
      isPillar ? "minecraft:deepslate_tiles" : "minecraft:deepslate_bricks"
    );
    if (isPillar) {
      placements.push({ dx: wx, dy: h + 1, dz: wz, blockId: "minecraft:campfire" });
    }
  }

  // 壮大なストームヴィル城門（z = -14 付近）
  for (const side of [-1, 1]) {
    for (let ox = 4; ox <= 6; ox++) {
      for (let oz = -15; oz <= -13; oz++) {
        pushColumn(placements, side * ox, oz, 1, 8, "minecraft:deepslate_bricks");
      }
    }
    placements.push({ dx: side * 5, dy: 9, dz: -14, blockId: "minecraft:campfire" });
  }
  for (let lx = -3; lx <= 3; lx++) {
    for (let lz = -15; lz <= -13; lz++) {
      pushColumn(placements, lx, lz, 6, 7, "minecraft:deepslate_tiles");
    }
    placements.push({ dx: lx, dy: 5, dz: -14, blockId: "minecraft:iron_bars" });
  }

  // 中央召喚台座 & 手前の祝福
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      placements.push({ dx, dy: 1, dz, blockId: dx === 0 && dz === 0 ? "minecraft:chiseled_deepslate" : "minecraft:deepslate_bricks" });
    }
  }
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "elden:altar_margit" });
  placements.push({ dx: 0, dy: 1, dz: -11, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 11,
    foundationDepth: 5,
    placements,
    guards: [
      { dx: -4, dy: 1, dz: -9, entityId: "elden:banished_knight" },
      { dx: 4, dy: 1, dz: -9, entityId: "elden:omenkiller" },
    ],
  };
}

function buildFarumAzulaBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.farum_azula.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorBlock = "minecraft:polished_blackstone_bricks";
      if (dist >= radius - 1.5) {
        floorBlock = "minecraft:calcite";
      } else if (Math.abs(dist - 8) < 0.8) {
        floorBlock = "minecraft:gilded_blackstone";
      } else if (rng() < 0.25) {
        floorBlock = "minecraft:cracked_polished_blackstone_bricks";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorBlock });
    }
  }

  // 8本の円形古代石柱（方解石＆黒石）と崩れた浮遊石
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(angle) * 14);
    const pz = Math.round(Math.sin(angle) * 14);
    const height = i % 2 === 0 ? 8 : 5 + Math.floor(rng() * 3);

    for (let ox = 0; ox <= 1; ox++) {
      for (let oz = 0; oz <= 1; oz++) {
        pushColumn(
          placements,
          px + ox,
          pz + oz,
          1,
          height,
          (ox + oz) % 2 === 0 ? "minecraft:calcite" : "minecraft:polished_blackstone_bricks"
        );
      }
    }
    placements.push({ dx: px, dy: height + 1, dz: pz, blockId: "minecraft:gilded_blackstone" });
    placements.push({ dx: px, dy: height + 2, dz: pz, blockId: "minecraft:soul_lantern" });

    // 浮遊する崩落石塊
    const floatY = height + 4 + (i % 3);
    placements.push({ dx: px + 1, dy: floatY, dz: pz, blockId: "minecraft:polished_blackstone" });
    placements.push({ dx: px, dy: floatY + 1, dz: pz + 1, blockId: "minecraft:calcite" });
    if (i % 2 === 0) {
      placements.push({ dx: px - 1, dy: floatY + 2, dz: pz, blockId: "minecraft:gilded_blackstone" });
    }
  }

  // 中央召喚台座 & 手前の祝福
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      placements.push({
        dx,
        dy: 1,
        dz,
        blockId: Math.abs(dx) <= 1 && Math.abs(dz) <= 1 ? "minecraft:gilded_blackstone" : "minecraft:polished_blackstone_bricks",
      });
    }
  }
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "elden:altar_maliketh" });
  placements.push({ dx: 0, dy: 1, dz: -13, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 2,
    clearHeight: 16,
    foundationDepth: 5,
    placements,
    guards: [
      { dx: -5, dy: 1, dz: 6, entityId: "elden:banished_knight" },
      { dx: 5, dy: 1, dz: 6, entityId: "elden:cleanrot_knight" },
    ],
  };
}

function buildErdtreeSanctuaryBlueprint(): RuinBlueprint {
  const radius = RUIN_CONFIGS.erdtree_sanctuary.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      const isOuterRim = dist >= radius - 1.3;
      const isCenterIsland = dist <= 3.5;
      const isEntrancePad = dz <= -14 && Math.abs(dx) <= 2.5;
      const isPath = Math.abs(dx) <= 1 && dz >= -14 && dz <= -4;

      if (isOuterRim || isCenterIsland || isEntrancePad || isPath) {
        const isGoldAccent =
          Math.abs(dist - 3.0) < 0.7 || Math.abs(dist - (radius - 0.8)) < 0.6 || (dx === 0 && dz === -16);
        placements.push({
          dx,
          dy: -1,
          dz,
          blockId: "minecraft:quartz_bricks",
        });
        placements.push({
          dx,
          dy: 0,
          dz,
          blockId: isGoldAccent ? "minecraft:gold_block" : "minecraft:smooth_quartz",
        });
      } else {
        // 浅瀬の黄金水盤（dy=-1 に底面、dy=0 に水深1ブロックの水）
        const isGlowSpot = (Math.abs(dx) % 6 === 0 && Math.abs(dz) % 6 === 0);
        placements.push({
          dx,
          dy: -1,
          dz,
          blockId: isGlowSpot ? "minecraft:sea_lantern" : "minecraft:quartz_bricks",
        });
        placements.push({
          dx,
          dy: 0,
          dz,
          blockId: "minecraft:water",
        });
      }
    }
  }

  // 周囲を囲む黄金光の柱群（10本）
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI * 2) / 10 + Math.PI / 10;
    const px = Math.round(Math.cos(angle) * (radius - 2));
    const pz = Math.round(Math.sin(angle) * (radius - 2));

    placements.push({ dx: px, dy: 0, dz: pz, blockId: "minecraft:gold_block" });
    for (let dy = 1; dy <= 10; dy++) {
      const blockId =
        dy === 1 || dy === 10
          ? "minecraft:gold_block"
          : dy % 2 === 0
            ? "minecraft:glowstone"
            : "minecraft:quartz_pillar";
      placements.push({ dx: px, dy, dz: pz, blockId });
    }
    placements.push({ dx: px, dy: 11, dz: pz, blockId: "minecraft:sea_lantern" });
  }

  // 中央聖壇（水位の上 dy=1..2） & 入口の祝福
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      placements.push({
        dx,
        dy: 1,
        dz,
        blockId: dx === 0 && dz === 0 ? "minecraft:glowstone" : "minecraft:gold_block",
      });
    }
  }
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "elden:altar_elden_beast" });
  placements.push({ dx: 0, dy: 1, dz: -16, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 14,
    foundationDepth: 5,
    placements,
    guards: [],
  };
}

function createBlueprint(ruin: RuinLocation, rng: () => number): RuinBlueprint {
  switch (ruin.kind) {
    case "small_ruin":
      return buildSmallRuinBlueprint(rng);
    case "stormveil_gate":
      return buildStormveilGateBlueprint(rng);
    case "farum_azula":
      return buildFarumAzulaBlueprint(rng);
    case "erdtree_sanctuary":
      return buildErdtreeSanctuaryBlueprint();
  }
}

function* buildRuinJob(dimension: Dimension, ruin: RuinLocation, seed: number): Generator<void, void, void> {
  try {
    // 中心チャンクがロードされるまで最大少し待機
    let baseY: number | undefined;
    for (let attempt = 0; attempt < 15; attempt++) {
      baseY = detectSafeSurfaceY(dimension, ruin.x, ruin.z);
      if (typeof baseY === "number") break;
      yield;
    }
    if (typeof baseY !== "number") {
      return;
    }

    const rng = createRng(hashSeedKey(seed, ruin.key));
    const blueprint = createBlueprint(ruin, rng);
    let opsInTick = 0;

    // 1. アリーナ上空クリア & 基礎の埋め込み
    const r = blueprint.clearRadius;
    const minWorldY = dimension.heightRange.min + 1;
    const maxWorldY = dimension.heightRange.max - 1;

    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) > r + 0.3) continue;
        const wx = ruin.x + dx;
        const wz = ruin.z + dz;

        // 上空クリア（dy = 1..clearHeight）
        for (let dy = 1; dy <= blueprint.clearHeight; dy++) {
          const wy = baseY + dy;
          if (wy >= maxWorldY) break;
          try {
            const existing = dimension.getBlock({ x: wx, y: wy, z: wz });
            if (existing && !existing.isAir) {
              dimension.setBlockType({ x: wx, y: wy, z: wz }, "minecraft:air");
              opsInTick++;
              if (opsInTick >= BLOCKS_PER_TICK_LIMIT) {
                opsInTick = 0;
                yield;
              }
            }
          } catch {
            // 未ロードチャンク端はスキップ
          }
        }

        // 基礎埋め込み（傾斜地対策: dy = -1..-foundationDepth）
        const startDepth = ruin.kind === "erdtree_sanctuary" ? -2 : -1;
        for (let dy = startDepth; dy >= -blueprint.foundationDepth; dy--) {
          const wy = baseY + dy;
          if (wy <= minWorldY) break;
          try {
            const existing = dimension.getBlock({ x: wx, y: wy, z: wz });
            if (existing && !existing.isAir && !existing.isLiquid) {
              break;
            }
            const foundationBlock =
              ruin.kind === "stormveil_gate"
                ? "minecraft:cobbled_deepslate"
                : ruin.kind === "farum_azula"
                  ? "minecraft:polished_blackstone"
                  : "minecraft:cobblestone";
            dimension.setBlockType({ x: wx, y: wy, z: wz }, foundationBlock);
            opsInTick++;
            if (opsInTick >= BLOCKS_PER_TICK_LIMIT) {
              opsInTick = 0;
              yield;
            }
          } catch {
            break;
          }
        }
      }
    }

    // 2. 構造物本体ブロック配置
    for (const p of blueprint.placements) {
      const wy = baseY + p.dy;
      if (wy <= minWorldY || wy >= maxWorldY) continue;
      try {
        dimension.setBlockType({ x: ruin.x + p.dx, y: wy, z: ruin.z + p.dz }, p.blockId);
      } catch {
        // 範囲外やチャンク未ロードは無視
      }
      opsInTick++;
      if (opsInTick >= BLOCKS_PER_TICK_LIMIT) {
        opsInTick = 0;
        yield;
      }
    }

    // 3. 小遺跡チェストへルート品を自動封入
    if (blueprint.chestOffset) {
      populateSmallRuinChest(
        dimension,
        {
          x: ruin.x + blueprint.chestOffset.dx,
          y: baseY + blueprint.chestOffset.dy,
          z: ruin.z + blueprint.chestOffset.dz,
        },
        rng
      );
    }

    // 4. 遺跡番兵スポーン
    for (const guard of blueprint.guards) {
      try {
        dimension.spawnEntity(guard.entityId, {
          x: ruin.x + guard.dx + 0.5,
          y: baseY + guard.dy,
          z: ruin.z + guard.dz + 0.5,
        });
      } catch {
        // 無視
      }
    }

    markRuinGenerated(ruin.key);

    // 近くのプレイヤーへ発見メッセージ
    for (const player of world.getAllPlayers()) {
      if (player.dimension.id !== dimension.id) continue;
      const dist = Math.hypot(player.location.x - ruin.x, player.location.z - ruin.z);
      if (dist <= RUIN_TRIGGER_DISTANCE + 30) {
        player.sendMessage(`§6§l[遺跡発見] §r§e${ruin.nameJa} §7が前方に現れた！`);
      }
    }
  } finally {
    queuedRuinKeys.delete(ruin.key);
  }
}

export function tickRuinGeneration(): void {
  const overworld = world.getDimension("overworld");
  const players = world.getAllPlayers();
  if (players.length === 0) return;

  const seed = getWorldSeed();
  const generatedSet = new Set(getGeneratedRuins());

  for (const player of players) {
    if (player.dimension.id !== overworld.id) continue;
    const nearby = getNearbyRuins(seed, player.location.x, player.location.z, RUIN_TRIGGER_DISTANCE);

    for (const ruin of nearby) {
      if (generatedSet.has(ruin.key) || queuedRuinKeys.has(ruin.key)) continue;
      queuedRuinKeys.add(ruin.key);
      system.runJob(buildRuinJob(overworld, ruin, seed));
    }
  }
}
