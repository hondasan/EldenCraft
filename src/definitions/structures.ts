export type RuinKind = "small_ruin" | "stormveil_gate" | "farum_azula" | "erdtree_sanctuary";

export interface RuinTypeConfig {
  kind: RuinKind;
  nameJa: string;
  arenaRadius: number;
  bossId?: string;
  altarBlockId?: string;
  minSpawnDistance?: number;
  maxSpawnDistance?: number;
}

export const RUIN_CONFIGS: Record<RuinKind, RuinTypeConfig> = {
  small_ruin: {
    kind: "small_ruin",
    nameJa: "狭間の小遺跡",
    arenaRadius: 8,
  },
  stormveil_gate: {
    kind: "stormveil_gate",
    nameJa: "ストームヴィル城門跡",
    arenaRadius: 15,
    bossId: "elden:margit",
    altarBlockId: "elden:altar_margit",
    minSpawnDistance: 380,
    maxSpawnDistance: 520,
  },
  farum_azula: {
    kind: "farum_azula",
    nameJa: "崩れゆくファルム・アズラ祭壇",
    arenaRadius: 17,
    bossId: "elden:maliketh",
    altarBlockId: "elden:altar_maliketh",
    minSpawnDistance: 950,
    maxSpawnDistance: 1250,
  },
  erdtree_sanctuary: {
    kind: "erdtree_sanctuary",
    nameJa: "黄金樹の聖域",
    arenaRadius: 20,
    bossId: "elden:elden_beast",
    altarBlockId: "elden:altar_elden_beast",
    minSpawnDistance: 1650,
    maxSpawnDistance: 2050,
  },
};

export const SMALL_RUIN_GRID_SIZE = 280;
export const RUIN_TRIGGER_DISTANCE = 80;

export interface LootEntry {
  itemId: string;
  weight: number;
  minCount: number;
  maxCount: number;
}

export const SMALL_RUIN_LOOT_POOL: LootEntry[] = [
  { itemId: "elden:golden_seed", weight: 32, minCount: 1, maxCount: 2 },
  { itemId: "elden:moonveil", weight: 14, minCount: 1, maxCount: 1 },
  { itemId: "elden:glintstone_staff", weight: 16, minCount: 1, maxCount: 1 },
  { itemId: "elden:antspur_rapier", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:executioners_greataxe", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:dark_moon_greatsword", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:rivers_of_blood", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:starscourge_greatsword", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:site_of_grace_item", weight: 14, minCount: 1, maxCount: 1 },
  { itemId: "minecraft:golden_apple", weight: 18, minCount: 1, maxCount: 2 },
  { itemId: "minecraft:diamond", weight: 12, minCount: 1, maxCount: 3 },
];
