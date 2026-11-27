import { Block, Dimension, ItemStack, system, world } from "@minecraft/server";
import {
  CHURCH_TOWER_LOOT_POOL,
  HIGH_TIER_LOOT_POOL,
  type LootEntry,
  RUIN_CONFIGS,
  RUIN_TRIGGER_DISTANCE,
  SMALL_RUIN_LOOT_POOL,
} from "../../definitions/structures.ts";
import { getGeneratedRuins, getWorldSeed, markRuinGenerated } from "../core/storage.ts";
import { getNearbyRuins, type RuinLocation } from "./ruinGrid.ts";

const BLOCKS_PER_TICK_LIMIT = 150;
const queuedRuinKeys = new Set<string>();

type LootPoolKind = "small" | "church_tower" | "high_tier";

interface BlockPlacement {
  dx: number;
  dy: number;
  dz: number;
  blockId: string;
}

interface ChestPlacement {
  dx: number;
  dy: number;
  dz: number;
  pool: LootPoolKind;
  minItems: number;
  maxItems: number;
  guaranteeEquipment?: boolean;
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
  foundationBlock: string;
  startDepth?: number;
  placements: BlockPlacement[];
  chests: ChestPlacement[];
  guards: GuardSpawn[];
  npcs?: GuardSpawn[];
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

function getLootPool(kind: LootPoolKind): LootEntry[] {
  switch (kind) {
    case "church_tower":
      return CHURCH_TOWER_LOOT_POOL;
    case "high_tier":
      return HIGH_TIER_LOOT_POOL;
    default:
      return SMALL_RUIN_LOOT_POOL;
  }
}

function pickWeightedLoot(poolSource: LootEntry[], rng: () => number, count: number): LootEntry[] {
  const pool = [...poolSource];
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

const NON_EQUIPMENT_LOOT_IDS = new Set<string>([
  "elden:golden_seed",
  "elden:smithing_stone",
  "elden:golden_rune_1",
  "elden:golden_rune_5",
  "elden:hero_rune",
  "elden:lord_rune",
  "elden:site_of_grace_item",
  "minecraft:golden_apple",
  "minecraft:enchanted_golden_apple",
  "minecraft:diamond",
]);

function populateChest(
  dimension: Dimension,
  loc: { x: number; y: number; z: number },
  chest: ChestPlacement,
  rng: () => number
): void {
  try {
    let chestBlock = dimension.getBlock(loc);
    if (!chestBlock) return;
    if (chestBlock.typeId !== "minecraft:chest") {
      dimension.setBlockType(loc, "minecraft:chest");
      chestBlock = dimension.getBlock(loc);
      if (!chestBlock) return;
    }
    const invComp = chestBlock.getComponent("minecraft:inventory");
    const container = invComp?.container;
    if (!container) return;

    const poolSource = getLootPool(chest.pool);
    const span = Math.max(0, chest.maxItems - chest.minItems);
    const itemCount = chest.minItems + Math.floor(rng() * (span + 1));
    const entries = pickWeightedLoot(poolSource, rng, itemCount);

    // 封牢「黄金の大宝箱」は高レア装備・タリスマン・遺灰を1つ確定封入
    if (chest.guaranteeEquipment) {
      const equipPool = poolSource.filter((e) => !NON_EQUIPMENT_LOOT_IDS.has(e.itemId));
      if (equipPool.length > 0 && !entries.some((e) => !NON_EQUIPMENT_LOOT_IDS.has(e.itemId))) {
        const guaranteed = pickWeightedLoot(equipPool, rng, 1)[0];
        if (guaranteed) {
          entries[0] = guaranteed;
        }
      }
    }

    const usedSlots = new Set<number>();
    for (const entry of entries) {
      const stackSize =
        entry.minCount + Math.floor(rng() * (entry.maxCount - entry.minCount + 1));
      let slot = Math.floor(rng() * container.size);
      while (usedSlots.has(slot) && usedSlots.size < container.size) {
        slot = (slot + 1) % container.size;
      }
      usedSlots.add(slot);
      try {
        container.setItem(slot, new ItemStack(entry.itemId, stackSize));
      } catch {
        try {
          container.setItem(slot, new ItemStack(entry.itemId, 1));
        } catch {
          // 未登録アイテム等の場合はスキップして他の戦利品を封入継続
        }
      }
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

function buildAltarPlatform(
  placements: BlockPlacement[],
  altarBlockId: string,
  outerBlock: string,
  innerBlock: string
): void {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      placements.push({
        dx,
        dy: 1,
        dz,
        blockId: dx === 0 && dz === 0 ? innerBlock : outerBlock,
      });
    }
  }
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: altarBlockId });
}

// ==========================================
// 探索・トレハン構造物 (5種)
// ==========================================
function buildSmallRuinBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.small_ruin.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      if (Math.hypot(dx, dz) > radius + 0.3) continue;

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
  for (let dz = -1; dz <= 1; dz++) {
    placements.push({
      dx: -5,
      dy: 4,
      dz,
      blockId: dz === 0 ? "minecraft:cracked_stone_bricks" : "minecraft:stone_bricks",
    });
  }
  placements.push({ dx: -5, dy: 3, dz: 0, blockId: "minecraft:lantern" });
  placements.push({ dx: 5, dy: 4, dz: -2, blockId: "minecraft:lantern" });
  placements.push({ dx: 0, dy: 1, dz: -6, blockId: "minecraft:lantern" });

  for (let deg = 0; deg < 360; deg += 18) {
    if (deg > 150 && deg < 210) continue;
    const rad = (deg * Math.PI) / 180;
    const wx = Math.round(Math.cos(rad) * (radius - 0.5));
    const wz = Math.round(Math.sin(rad) * (radius - 0.5));
    const wallH = 1 + Math.floor(rng() * 3);
    pushColumn(
      placements,
      wx,
      wz,
      1,
      wallH,
      rng() < 0.5 ? "minecraft:mossy_stone_bricks" : "minecraft:cracked_stone_bricks"
    );
  }

  placements.push({ dx: 0, dy: 1, dz: 0, blockId: "elden:site_of_grace" });
  placements.push({ dx: 2, dy: 1, dz: 2, blockId: "minecraft:chest" });

  const guardCandidates = [
    "elden:banished_knight",
    "elden:cleanrot_knight",
    "elden:omenkiller",
    "elden:godrick_soldier",
  ];
  const guards: GuardSpawn[] = [
    { dx: -3, dy: 1, dz: 3, entityId: guardCandidates[Math.floor(rng() * guardCandidates.length)] },
  ];
  if (rng() < 0.65) {
    guards.push({
      dx: 3,
      dy: 1,
      dz: -3,
      entityId: guardCandidates[Math.floor(rng() * guardCandidates.length)],
    });
  }

  const npcs: GuardSpawn[] = [];
  if (rng() < 0.3) {
    npcs.push({ dx: -2, dy: 1, dz: -2, entityId: "elden:npc_alexander" });
  }

  return {
    clearRadius: radius + 1,
    clearHeight: 7,
    foundationDepth: 4,
    foundationBlock: "minecraft:cobblestone",
    placements,
    chests: [{ dx: 2, dy: 1, dz: 2, pool: "small", minItems: 3, maxItems: 5 }],
    guards,
    npcs,
  };
}

function buildErdtreeChurchBlueprint(): RuinBlueprint {
  const radius = RUIN_CONFIGS.erdtree_church.arenaRadius;
  const placements: BlockPlacement[] = [];

  // 聖堂床（長方形ベースを円形クリア内に収める）
  for (let dx = -7; dx <= 7; dx++) {
    for (let dz = -8; dz <= 8; dz++) {
      const isAisle = Math.abs(dx) <= 1;
      const isBorder = Math.abs(dx) === 7 || Math.abs(dz) === 8;
      let floorId = "minecraft:stone_bricks";
      if (isAisle) floorId = "minecraft:smooth_quartz";
      else if (isBorder) floorId = "minecraft:chiseled_stone_bricks";
      else if ((dx + dz) % 2 === 0) floorId = "minecraft:quartz_bricks";
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 外壁＆ステンドグラス窓（東西側面＋北奥）
  for (let dz = -7; dz <= 7; dz++) {
    const isWindow = Math.abs(dz) % 3 === 0;
    for (const side of [-6, 6]) {
      if (isWindow) {
        placements.push({ dx: side, dy: 1, dz, blockId: "minecraft:stone_bricks" });
        placements.push({
          dx: side,
          dy: 2,
          dz,
          blockId: dz === 0 ? "minecraft:yellow_stained_glass" : "minecraft:orange_stained_glass",
        });
        placements.push({ dx: side, dy: 3, dz, blockId: "minecraft:cyan_stained_glass" });
        placements.push({ dx: side, dy: 4, dz, blockId: "minecraft:yellow_stained_glass" });
        placements.push({ dx: side, dy: 5, dz, blockId: "minecraft:stone_bricks" });
      } else {
        pushColumn(placements, side, dz, 1, 5, "minecraft:stone_bricks");
      }
    }
  }

  // 奥壁（dz = 7）と大ステンドグラス
  for (let dx = -5; dx <= 5; dx++) {
    if (Math.abs(dx) <= 2) {
      placements.push({ dx, dy: 1, dz: 7, blockId: "minecraft:quartz_bricks" });
      placements.push({ dx, dy: 2, dz: 7, blockId: "minecraft:yellow_stained_glass" });
      placements.push({ dx, dy: 3, dz: 7, blockId: "minecraft:yellow_stained_glass" });
      placements.push({ dx, dy: 4, dz: 7, blockId: "minecraft:orange_stained_glass" });
      placements.push({ dx, dy: 5, dz: 7, blockId: "minecraft:gold_block" });
      placements.push({ dx, dy: 6, dz: 7, blockId: "minecraft:stone_bricks" });
    } else {
      pushColumn(placements, dx, 7, 1, 6, "minecraft:stone_bricks");
    }
  }

  // 入口門柱（dz = -7）
  for (const side of [-5, -4, -3, 3, 4, 5]) {
    pushColumn(placements, side, -7, 1, 5, "minecraft:stone_bricks");
  }
  for (let dx = -3; dx <= 3; dx++) {
    placements.push({ dx, dy: 5, dz: -7, blockId: "minecraft:chiseled_stone_bricks" });
  }

  // 屋根（部分的に崩れた聖堂のアーチ梁）
  for (let dz = -6; dz <= 6; dz += 3) {
    for (let dx = -6; dx <= 6; dx++) {
      const archH = Math.abs(dx) <= 2 ? 7 : 6;
      placements.push({ dx, dy: archH, dz, blockId: "minecraft:quartz_bricks" });
    }
  }
  // 黄金ランプ（四隅＋祭壇横）
  const lampSpots: Array<[number, number, number]> = [
    [-4, 4, -4],
    [4, 4, -4],
    [-4, 4, 4],
    [4, 4, 4],
    [-3, 2, 5],
    [3, 2, 5],
  ];
  for (const [lx, ly, lz] of lampSpots) {
    placements.push({ dx: lx, dy: ly, dz: lz, blockId: "minecraft:gold_block" });
    placements.push({ dx: lx, dy: ly - 1, dz: lz, blockId: "minecraft:lantern" });
  }

  // 祭壇台座＋祝福＋教会チェスト
  for (let dx = -2; dx <= 2; dx++) {
    placements.push({ dx, dy: 1, dz: 5, blockId: "minecraft:smooth_quartz" });
  }
  placements.push({ dx: 0, dy: 2, dz: 5, blockId: "elden:site_of_grace" });
  placements.push({ dx: -2, dy: 2, dz: 5, blockId: "minecraft:glowstone" });
  placements.push({ dx: 2, dy: 2, dz: 5, blockId: "minecraft:chest" });

  return {
    clearRadius: radius + 1,
    clearHeight: 9,
    foundationDepth: 4,
    foundationBlock: "minecraft:stone_bricks",
    placements,
    chests: [{ dx: 2, dy: 2, dz: 5, pool: "church_tower", minItems: 3, maxItems: 5 }],
    guards: [{ dx: 0, dy: 1, dz: 0, entityId: "elden:living_jar" }],
    npcs: [{ dx: -3, dy: 1, dz: 2, entityId: "elden:npc_kale" }],
  };
}

function buildSorcererTowerBlueprint(): RuinBlueprint {
  const radius = RUIN_CONFIGS.sorcerer_tower.arenaRadius;
  const placements: BlockPlacement[] = [];

  // 基礎円盤
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > radius + 0.2) continue;
      placements.push({
        dx,
        dy: 0,
        dz,
        blockId: d <= 5.2 ? "minecraft:deepslate_tiles" : "minecraft:stone_bricks",
      });
    }
  }

  // 3層石塔 (半径5m、高さ15m: 1F=1..5, 2F=6..10, 3F=11..15)
  const towerR = 5;
  for (let dy = 1; dy <= 15; dy++) {
    for (let dx = -towerR; dx <= towerR; dx++) {
      for (let dz = -towerR; dz <= towerR; dz++) {
        const d = Math.hypot(dx, dz);
        if (d < 4.1 || d > 5.3) continue;
        // 南側入口開口 (dz < 0, |dx| <= 1, dy <= 3)
        if (dz < -3 && Math.abs(dx) <= 1 && dy <= 3) continue;
        // 輝石窓
        const isWindow = (dy === 3 || dy === 8 || dy === 13) && (Math.abs(dx) <= 1 || Math.abs(dz) <= 1);
        let blockId = dy % 5 === 0 ? "minecraft:chiseled_deepslate" : "minecraft:deepslate_bricks";
        if (isWindow && dz >= -3) {
          blockId = "minecraft:blue_stained_glass";
        }
        placements.push({ dx, dy, dz, blockId });
      }
    }
  }

  // 2F (dy=5) と 3F (dy=10) と 屋上 (dy=15) の床（昇降吹き抜けを残す）
  for (const floorY of [5, 10, 15]) {
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        if (Math.hypot(dx, dz) > 4.2) continue;
        // 壁沿いステップ用の吹き抜け (1F→2Fは東〜北、2F→3Fは西〜南)
        if (floorY === 5 && dx >= 1 && dz >= -2 && dz <= 2) continue;
        if (floorY === 10 && dx <= -1 && dz >= -2 && dz <= 2) continue;
        placements.push({
          dx,
          dy: floorY,
          dz,
          blockId: Math.abs(dx) <= 1 && Math.abs(dz) <= 1 ? "minecraft:lapis_block" : "minecraft:deepslate_tiles",
        });
      }
    }
  }

  // 1F→2F ステップ (dy=1..5)
  const steps1to2: Array<[number, number, number]> = [
    [3, 1, -2],
    [3, 2, -1],
    [3, 3, 0],
    [3, 4, 1],
    [3, 5, 2],
  ];
  for (const [sx, sy, sz] of steps1to2) {
    placements.push({ dx: sx, dy: sy, dz: sz, blockId: "minecraft:stone_bricks" });
  }

  // 2F→3F ステップ (dy=6..10)
  const steps2to3: Array<[number, number, number]> = [
    [-3, 6, 2],
    [-3, 7, 1],
    [-3, 8, 0],
    [-3, 9, -1],
    [-3, 10, -2],
  ];
  for (const [sx, sy, sz] of steps2to3) {
    placements.push({ dx: sx, dy: sy, dz: sz, blockId: "minecraft:stone_bricks" });
  }

  // 屋上飾りの尖塔・輝石ランタン
  for (let deg = 0; deg < 360; deg += 45) {
    const rad = (deg * Math.PI) / 180;
    const px = Math.round(Math.cos(rad) * 4.7);
    const pz = Math.round(Math.sin(rad) * 4.7);
    placements.push({ dx: px, dy: 16, dz: pz, blockId: "minecraft:amethyst_block" });
    placements.push({ dx: px, dy: 17, dz: pz, blockId: "minecraft:soul_lantern" });
  }
  placements.push({ dx: 0, dy: 16, dz: 0, blockId: "minecraft:sea_lantern" });

  // 各層の輝石ランタン
  placements.push({ dx: -3, dy: 1, dz: -3, blockId: "minecraft:soul_lantern" });
  placements.push({ dx: 3, dy: 1, dz: 3, blockId: "minecraft:soul_lantern" });
  placements.push({ dx: 0, dy: 6, dz: 3, blockId: "minecraft:soul_lantern" });
  placements.push({ dx: 0, dy: 11, dz: 3, blockId: "minecraft:soul_lantern" });

  // 1F入口前に祝福、3F中央に宝箱
  placements.push({ dx: 0, dy: 1, dz: -6, blockId: "elden:site_of_grace" });
  placements.push({ dx: 0, dy: 11, dz: 0, blockId: "minecraft:chest" });

  return {
    clearRadius: radius + 1,
    clearHeight: 19,
    foundationDepth: 4,
    foundationBlock: "minecraft:cobbled_deepslate",
    placements,
    chests: [{ dx: 0, dy: 11, dz: 0, pool: "church_tower", minItems: 3, maxItems: 5 }],
    guards: [
      { dx: 0, dy: 1, dz: 2, entityId: "elden:glintstone_sorcerer" },
      { dx: 0, dy: 6, dz: 0, entityId: "elden:glintstone_sorcerer" },
    ],
    npcs: [{ dx: 2, dy: 11, dz: 1, entityId: "elden:npc_ranni" }],
  };
}

function buildEvergaolBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.evergaol.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorId = "minecraft:polished_blackstone_bricks";
      if (dist <= 2.8) {
        floorId = Math.abs(dx) <= 1 && Math.abs(dz) <= 1 ? "minecraft:gold_block" : "minecraft:gilded_blackstone";
      } else if (Math.abs(dist - 6.5) < 0.8) {
        floorId = "minecraft:crying_obsidian";
      } else if (dist >= radius - 1.2) {
        floorId = "minecraft:obsidian";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 円形黒石柱の封牢結界（8本＋光る結界ランタン）
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(angle) * (radius - 1));
    const pz = Math.round(Math.sin(angle) * (radius - 1));
    pushColumn(placements, px, pz, 1, 5, i % 2 === 0 ? "minecraft:crying_obsidian" : "minecraft:polished_blackstone");
    placements.push({ dx: px, dy: 6, dz: pz, blockId: "minecraft:gilded_blackstone" });
    placements.push({ dx: px, dy: 7, dz: pz, blockId: "minecraft:soul_lantern" });
  }

  // 入口側の祝福＆中央の「黄金の大宝箱」
  placements.push({ dx: 0, dy: 1, dz: -9, blockId: "elden:site_of_grace" });
  placements.push({ dx: 0, dy: 1, dz: 0, blockId: "minecraft:gold_block" });
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "minecraft:chest" });
  placements.push({ dx: -1, dy: 1, dz: 0, blockId: "minecraft:glowstone" });
  placements.push({ dx: 1, dy: 1, dz: 0, blockId: "minecraft:glowstone" });

  const bossGuard = rng() < 0.5 ? "elden:crucible_knight" : "elden:black_knife_assassin";

  return {
    clearRadius: radius + 1,
    clearHeight: 9,
    foundationDepth: 4,
    foundationBlock: "minecraft:polished_blackstone",
    placements,
    chests: [
      {
        dx: 0,
        dy: 2,
        dz: 0,
        pool: "high_tier",
        minItems: 4,
        maxItems: 5,
        guaranteeEquipment: true,
      },
    ],
    guards: [{ dx: 0, dy: 1, dz: 4, entityId: bossGuard }],
  };
}

function buildTreasureShrineBlueprint(): RuinBlueprint {
  const radius = RUIN_CONFIGS.treasure_shrine.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      if (Math.hypot(dx, dz) > radius + 0.3) continue;
      const isCenter = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
      placements.push({
        dx,
        dy: 0,
        dz,
        blockId: isCenter ? "minecraft:chiseled_stone_bricks" : "minecraft:mossy_stone_bricks",
      });
    }
  }

  // 四隅の小柱とランタン
  const corners: Array<[number, number]> = [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ];
  for (const [cx, cz] of corners) {
    pushColumn(placements, cx, cz, 1, 2, "minecraft:stone_bricks");
    placements.push({ dx: cx, dy: 3, dz: cz, blockId: "minecraft:lantern" });
  }

  // 石座＋チェスト2個（気軽に拾えるトレハン祭壇）
  placements.push({ dx: 0, dy: 1, dz: 0, blockId: "minecraft:gold_block" });
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "minecraft:lantern" });
  placements.push({ dx: -1, dy: 1, dz: 1, blockId: "minecraft:chest" });
  placements.push({ dx: 1, dy: 1, dz: 1, blockId: "minecraft:chest" });

  return {
    clearRadius: radius + 1,
    clearHeight: 5,
    foundationDepth: 3,
    foundationBlock: "minecraft:cobblestone",
    placements,
    chests: [
      { dx: -1, dy: 1, dz: 1, pool: "small", minItems: 2, maxItems: 3 },
      { dx: 1, dy: 1, dz: 1, pool: "small", minItems: 2, maxItems: 3 },
    ],
    guards: [],
  };
}

// ==========================================
// ボスアリーナ (9種)
// ==========================================
function buildTreeSentinelRoadBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.tree_sentinel_road.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      if (Math.hypot(dx, dz) > radius + 0.3) continue;
      let floorId = rng() < 0.3 ? "minecraft:mossy_stone_bricks" : "minecraft:stone_bricks";
      if (Math.abs(dx) <= 4) {
        floorId = Math.abs(dx) === 4 ? "minecraft:gold_block" : "minecraft:smooth_stone";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 街道沿いの黄金街灯柱
  for (const dz of [-10, -4, 4, 10]) {
    for (const side of [-5, 5]) {
      pushColumn(placements, side, dz, 1, 4, "minecraft:stone_bricks");
      placements.push({ dx: side, dy: 5, dz, blockId: "minecraft:gold_block" });
      placements.push({ dx: side, dy: 6, dz, blockId: "minecraft:lantern" });
    }
  }

  buildAltarPlatform(placements, "elden:altar_tree_sentinel", "minecraft:stone_bricks", "minecraft:gold_block");
  placements.push({ dx: 0, dy: 1, dz: -11, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 9,
    foundationDepth: 4,
    foundationBlock: "minecraft:cobblestone",
    placements,
    chests: [],
    guards: [{ dx: -3, dy: 1, dz: -8, entityId: "elden:godrick_soldier" }],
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

  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const wx = Math.round(Math.sin(rad) * radius);
    const wz = Math.round(-Math.cos(rad) * radius);
    if (wz < -10 && Math.abs(wx) <= 3) continue;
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

  buildAltarPlatform(placements, "elden:altar_margit", "minecraft:deepslate_bricks", "minecraft:chiseled_deepslate");
  placements.push({ dx: 0, dy: 1, dz: -11, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 11,
    foundationDepth: 5,
    foundationBlock: "minecraft:cobbled_deepslate",
    placements,
    chests: [],
    guards: [
      { dx: -4, dy: 1, dz: -9, entityId: "elden:banished_knight" },
      { dx: 4, dy: 1, dz: -9, entityId: "elden:omenkiller" },
    ],
  };
}

function buildRadahnDunesBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.radahn_dunes.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorId = rng() < 0.6 ? "minecraft:red_sand" : "minecraft:red_sandstone";
      if (dist <= 3.5) floorId = "minecraft:cut_red_sandstone";
      else if (dist >= radius - 1.5) floorId = "minecraft:red_terracotta";
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 赤獅子の戦旗柱＆武器塚モニュメント
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(a) * (radius - 2));
    const pz = Math.round(Math.sin(a) * (radius - 2));
    pushColumn(placements, px, pz, 1, 5, "minecraft:red_sandstone");
    placements.push({ dx: px, dy: 6, dz: pz, blockId: "minecraft:red_wool" });
    placements.push({ dx: px, dy: 7, dz: pz, blockId: "minecraft:torch" });
  }
  for (const [bx, bz] of [
    [-8, 6],
    [8, 6],
    [-9, -5],
    [9, -5],
  ]) {
    placements.push({ dx: bx, dy: 1, dz: bz, blockId: "minecraft:iron_bars" });
    placements.push({ dx: bx, dy: 2, dz: bz, blockId: "minecraft:iron_bars" });
    placements.push({ dx: bx + 1, dy: 1, dz: bz, blockId: "minecraft:campfire" });
  }

  buildAltarPlatform(placements, "elden:altar_radahn", "minecraft:red_sandstone", "minecraft:gold_block");
  placements.push({ dx: 0, dy: 1, dz: -13, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 12,
    foundationDepth: 5,
    foundationBlock: "minecraft:red_sandstone",
    placements,
    chests: [],
    guards: [],
  };
}

function buildMohgwynPalaceBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.mohgwyn_palace.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorId = "minecraft:polished_blackstone_bricks";
      if (Math.abs(dist - 8) < 0.9 || Math.abs(dx) === 0 || Math.abs(dz) === 0) {
        floorId = "minecraft:red_nether_bricks";
      } else if (rng() < 0.14) {
        floorId = "minecraft:nether_wart_block";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 血の王朝柱列
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(a) * (radius - 2));
    const pz = Math.round(Math.sin(a) * (radius - 2));
    pushColumn(placements, px, pz, 1, 6, "minecraft:red_nether_bricks");
    placements.push({ dx: px, dy: 7, dz: pz, blockId: "minecraft:gilded_blackstone" });
    placements.push({ dx: px, dy: 8, dz: pz, blockId: "minecraft:soul_campfire" });
  }

  // 血の祭壇・発光演出
  for (const [mx, mz] of [
    [-5, 5],
    [5, 5],
    [-5, -5],
    [5, -5],
  ]) {
    placements.push({ dx: mx, dy: 0, dz: mz, blockId: "minecraft:magma" });
    placements.push({ dx: mx, dy: 1, dz: mz, blockId: "minecraft:redstone_torch" });
  }

  buildAltarPlatform(placements, "elden:altar_mohg", "minecraft:red_nether_bricks", "minecraft:gilded_blackstone");
  placements.push({ dx: 0, dy: 1, dz: -12, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 12,
    foundationDepth: 5,
    foundationBlock: "minecraft:nether_bricks",
    placements,
    chests: [],
    guards: [{ dx: 0, dy: 1, dz: -8, entityId: "elden:albinauric" }],
  };
}

function buildLeyndellThroneBlueprint(): RuinBlueprint {
  const radius = RUIN_CONFIGS.leyndell_throne.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorId = "minecraft:smooth_quartz";
      if (dist >= radius - 1.5 || Math.abs(dist - 9) < 0.7) {
        floorId = "minecraft:gold_block";
      } else if (Math.abs(dx) <= 2 && dz < 0) {
        floorId = "minecraft:quartz_bricks";
      }
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 王都の黄金柱＆奥のエルデ玉座背壁
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10 + Math.PI / 10;
    const px = Math.round(Math.cos(a) * (radius - 2));
    const pz = Math.round(Math.sin(a) * (radius - 2));
    pushColumn(placements, px, pz, 1, 7, "minecraft:quartz_pillar");
    placements.push({ dx: px, dy: 8, dz: pz, blockId: "minecraft:gold_block" });
    placements.push({ dx: px, dy: 9, dz: pz, blockId: "minecraft:glowstone" });
  }

  for (let dx = -4; dx <= 4; dx++) {
    const h = Math.abs(dx) <= 1 ? 6 : 4;
    pushColumn(placements, dx, radius - 3, 1, h, "minecraft:quartz_bricks");
    placements.push({ dx, dy: h + 1, dz: radius - 3, blockId: "minecraft:gold_block" });
  }

  buildAltarPlatform(placements, "elden:altar_godfrey", "minecraft:quartz_bricks", "minecraft:gold_block");
  placements.push({ dx: 0, dy: 1, dz: -13, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 13,
    foundationDepth: 5,
    foundationBlock: "minecraft:quartz_bricks",
    placements,
    chests: [],
    guards: [{ dx: -4, dy: 1, dz: 6, entityId: "elden:crucible_knight" }],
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

    const floatY = height + 4 + (i % 3);
    placements.push({ dx: px + 1, dy: floatY, dz: pz, blockId: "minecraft:polished_blackstone" });
    placements.push({ dx: px, dy: floatY + 1, dz: pz + 1, blockId: "minecraft:calcite" });
    if (i % 2 === 0) {
      placements.push({ dx: px - 1, dy: floatY + 2, dz: pz, blockId: "minecraft:gilded_blackstone" });
    }
  }

  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      placements.push({
        dx,
        dy: 1,
        dz,
        blockId:
          Math.abs(dx) <= 1 && Math.abs(dz) <= 1
            ? "minecraft:gilded_blackstone"
            : "minecraft:polished_blackstone_bricks",
      });
    }
  }
  placements.push({ dx: 0, dy: 2, dz: 0, blockId: "elden:altar_maliketh" });
  placements.push({ dx: 0, dy: 1, dz: -13, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 2,
    clearHeight: 16,
    foundationDepth: 5,
    foundationBlock: "minecraft:polished_blackstone",
    placements,
    chests: [],
    guards: [
      { dx: -5, dy: 1, dz: 6, entityId: "elden:banished_knight" },
      { dx: 5, dy: 1, dz: 6, entityId: "elden:cleanrot_knight" },
    ],
  };
}

function buildDragonStormBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.dragon_storm.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      let floorId = "minecraft:deepslate_tiles";
      if (dist >= radius - 1.5) floorId = "minecraft:oxidized_copper";
      else if (Math.abs(dist - 10) < 0.9) floorId = "minecraft:gold_block";
      else if (rng() < 0.25) floorId = "minecraft:polished_basalt";
      placements.push({ dx, dy: 0, dz, blockId: floorId });
    }
  }

  // 古竜の嵐柱と赤雷結晶
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(a) * (radius - 2));
    const pz = Math.round(Math.sin(a) * (radius - 2));
    const h = 6 + (i % 3);
    pushColumn(placements, px, pz, 1, h, "minecraft:basalt");
    placements.push({ dx: px, dy: h + 1, dz: pz, blockId: "minecraft:amethyst_block" });
    placements.push({ dx: px, dy: h + 2, dz: pz, blockId: "minecraft:sea_lantern" });
    // 嵐中の浮遊石
    placements.push({ dx: px, dy: h + 5, dz: pz, blockId: "minecraft:deepslate_bricks" });
  }

  buildAltarPlatform(placements, "elden:altar_placidusax", "minecraft:deepslate_tiles", "minecraft:amethyst_block");
  placements.push({ dx: 0, dy: 1, dz: -15, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 2,
    clearHeight: 16,
    foundationDepth: 5,
    foundationBlock: "minecraft:cobbled_deepslate",
    placements,
    chests: [],
    guards: [],
  };
}

function buildHaligtreeRootsBlueprint(rng: () => number): RuinBlueprint {
  const radius = RUIN_CONFIGS.haligtree_roots.arenaRadius;
  const placements: BlockPlacement[] = [];

  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > radius + 0.3) continue;

      const isRim = dist >= radius - 1.5;
      const isCenter = dist <= 3.5;
      const isPath = Math.abs(dx) <= 2 && dz <= -3;

      if (isRim || isCenter || isPath) {
        placements.push({ dx, dy: -1, dz, blockId: "minecraft:moss_block" });
        placements.push({
          dx,
          dy: 0,
          dz,
          blockId: isRim
            ? "minecraft:gold_block"
            : isCenter
              ? "minecraft:quartz_bricks"
              : rng() < 0.35
                ? "minecraft:moss_block"
                : "minecraft:smooth_quartz",
        });
      } else {
        placements.push({ dx, dy: -1, dz, blockId: "minecraft:moss_block" });
        placements.push({ dx, dy: 0, dz, blockId: "minecraft:water" });
      }
    }
  }

  // 聖樹の白樺大木根＆花葉
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
    const px = Math.round(Math.cos(a) * (radius - 2));
    const pz = Math.round(Math.sin(a) * (radius - 2));
    pushColumn(placements, px, pz, 1, 6, "minecraft:birch_log");
    placements.push({ dx: px, dy: 7, dz: pz, blockId: "minecraft:flowering_azalea_leaves" });
    placements.push({ dx: px, dy: 8, dz: pz, blockId: "minecraft:glowstone" });
  }

  buildAltarPlatform(placements, "elden:altar_malenia", "minecraft:quartz_bricks", "minecraft:gold_block");
  placements.push({ dx: 0, dy: 1, dz: -14, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 12,
    foundationDepth: 5,
    foundationBlock: "minecraft:moss_block",
    startDepth: -2,
    placements,
    chests: [],
    guards: [{ dx: 4, dy: 1, dz: -10, entityId: "elden:cleanrot_knight" }],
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
        const isGlowSpot = Math.abs(dx) % 6 === 0 && Math.abs(dz) % 6 === 0;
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

  buildAltarPlatform(placements, "elden:altar_elden_beast", "minecraft:gold_block", "minecraft:glowstone");
  placements.push({ dx: 0, dy: 1, dz: -16, blockId: "elden:site_of_grace" });

  return {
    clearRadius: radius + 1,
    clearHeight: 14,
    foundationDepth: 5,
    foundationBlock: "minecraft:cobblestone",
    startDepth: -2,
    placements,
    chests: [],
    guards: [],
  };
}

function createBlueprint(ruin: RuinLocation, rng: () => number): RuinBlueprint {
  switch (ruin.kind) {
    case "small_ruin":
      return buildSmallRuinBlueprint(rng);
    case "erdtree_church":
      return buildErdtreeChurchBlueprint();
    case "sorcerer_tower":
      return buildSorcererTowerBlueprint();
    case "evergaol":
      return buildEvergaolBlueprint(rng);
    case "treasure_shrine":
      return buildTreasureShrineBlueprint();
    case "tree_sentinel_road":
      return buildTreeSentinelRoadBlueprint(rng);
    case "stormveil_gate":
      return buildStormveilGateBlueprint(rng);
    case "radahn_dunes":
      return buildRadahnDunesBlueprint(rng);
    case "mohgwyn_palace":
      return buildMohgwynPalaceBlueprint(rng);
    case "leyndell_throne":
      return buildLeyndellThroneBlueprint();
    case "farum_azula":
      return buildFarumAzulaBlueprint(rng);
    case "dragon_storm":
      return buildDragonStormBlueprint(rng);
    case "haligtree_roots":
      return buildHaligtreeRootsBlueprint(rng);
    case "erdtree_sanctuary":
      return buildErdtreeSanctuaryBlueprint();
  }
}

function* buildRuinJob(dimension: Dimension, ruin: RuinLocation, seed: number): Generator<void, void, void> {
  try {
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

    const r = blueprint.clearRadius;
    const minWorldY = dimension.heightRange.min + 1;
    const maxWorldY = dimension.heightRange.max - 1;

    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) > r + 0.3) continue;
        const wx = ruin.x + dx;
        const wz = ruin.z + dz;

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

        const startDepth = blueprint.startDepth ?? -1;
        for (let dy = startDepth; dy >= -blueprint.foundationDepth; dy--) {
          const wy = baseY + dy;
          if (wy <= minWorldY) break;
          try {
            const existing = dimension.getBlock({ x: wx, y: wy, z: wz });
            if (existing && !existing.isAir && !existing.isLiquid) {
              break;
            }
            dimension.setBlockType({ x: wx, y: wy, z: wz }, blueprint.foundationBlock);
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

    for (const chest of blueprint.chests) {
      populateChest(
        dimension,
        {
          x: ruin.x + chest.dx,
          y: baseY + chest.dy,
          z: ruin.z + chest.dz,
        },
        chest,
        rng
      );
    }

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

    if (blueprint.npcs && blueprint.npcs.length > 0) {
      const npc = blueprint.npcs[0];
      const npcLoc = {
        x: ruin.x + npc.dx + 0.5,
        y: baseY + npc.dy,
        z: ruin.z + npc.dz + 0.5,
      };
      try {
        const existing = dimension.getEntities({
          location: { x: ruin.x, y: baseY, z: ruin.z },
          maxDistance: blueprint.clearRadius + 8,
          type: npc.entityId,
        });
        if (existing.length === 0) {
          dimension.spawnEntity(npc.entityId, npcLoc);
        }
      } catch {
        // 無視
      }
    }

    markRuinGenerated(ruin.key);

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
