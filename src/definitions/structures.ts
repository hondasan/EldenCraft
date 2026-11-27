export type RuinKind =
  // 探索・トレハン構造物 (5種)
  | "small_ruin"
  | "erdtree_church"
  | "sorcerer_tower"
  | "evergaol"
  | "treasure_shrine"
  // ボスアリーナ (9種)
  | "tree_sentinel_road"
  | "stormveil_gate"
  | "radahn_dunes"
  | "mohgwyn_palace"
  | "leyndell_throne"
  | "farum_azula"
  | "dragon_storm"
  | "haligtree_roots"
  | "erdtree_sanctuary";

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
  erdtree_church: {
    kind: "erdtree_church",
    nameJa: "黄金樹の教会",
    arenaRadius: 9,
  },
  sorcerer_tower: {
    kind: "sorcerer_tower",
    nameJa: "魔術師の塔",
    arenaRadius: 8,
  },
  evergaol: {
    kind: "evergaol",
    nameJa: "封牢",
    arenaRadius: 11,
  },
  treasure_shrine: {
    kind: "treasure_shrine",
    nameJa: "トレハン宝箱祭壇",
    arenaRadius: 4,
  },
  tree_sentinel_road: {
    kind: "tree_sentinel_road",
    nameJa: "黄金の街道跡",
    arenaRadius: 14,
    bossId: "elden:tree_sentinel",
    altarBlockId: "elden:altar_tree_sentinel",
    minSpawnDistance: 240,
    maxSpawnDistance: 340,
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
  radahn_dunes: {
    kind: "radahn_dunes",
    nameJa: "赤獅子の砂丘戦場",
    arenaRadius: 17,
    bossId: "elden:radahn",
    altarBlockId: "elden:altar_radahn",
    minSpawnDistance: 620,
    maxSpawnDistance: 780,
  },
  mohgwyn_palace: {
    kind: "mohgwyn_palace",
    nameJa: "モーグウィン血の王朝神殿",
    arenaRadius: 16,
    bossId: "elden:mohg",
    altarBlockId: "elden:altar_mohg",
    minSpawnDistance: 820,
    maxSpawnDistance: 980,
  },
  leyndell_throne: {
    kind: "leyndell_throne",
    nameJa: "王都エルデの玉座",
    arenaRadius: 17,
    bossId: "elden:godfrey",
    altarBlockId: "elden:altar_godfrey",
    minSpawnDistance: 1050,
    maxSpawnDistance: 1220,
  },
  farum_azula: {
    kind: "farum_azula",
    nameJa: "崩れゆくファルム・アズラ祭壇",
    arenaRadius: 17,
    bossId: "elden:maliketh",
    altarBlockId: "elden:altar_maliketh",
    minSpawnDistance: 1280,
    maxSpawnDistance: 1460,
  },
  dragon_storm: {
    kind: "dragon_storm",
    nameJa: "嵐の中心・竜王の領域",
    arenaRadius: 19,
    bossId: "elden:placidusax",
    altarBlockId: "elden:altar_placidusax",
    minSpawnDistance: 1520,
    maxSpawnDistance: 1720,
  },
  haligtree_roots: {
    kind: "haligtree_roots",
    nameJa: "聖樹の根元",
    arenaRadius: 18,
    bossId: "elden:malenia",
    altarBlockId: "elden:altar_malenia",
    minSpawnDistance: 1780,
    maxSpawnDistance: 1980,
  },
  erdtree_sanctuary: {
    kind: "erdtree_sanctuary",
    nameJa: "黄金樹の聖域",
    arenaRadius: 20,
    bossId: "elden:elden_beast",
    altarBlockId: "elden:altar_elden_beast",
    minSpawnDistance: 2050,
    maxSpawnDistance: 2300,
  },
};

export const SMALL_RUIN_GRID_SIZE = 260;
export const TREASURE_SHRINE_GRID_SIZE = 160;
export const RUIN_TRIGGER_DISTANCE = 80;

export const BOSS_PROGRESSION_ORDER: RuinKind[] = [
  "tree_sentinel_road",
  "stormveil_gate",
  "radahn_dunes",
  "mohgwyn_palace",
  "leyndell_throne",
  "farum_azula",
  "dragon_storm",
  "haligtree_roots",
  "erdtree_sanctuary",
];

export interface LootEntry {
  itemId: string;
  weight: number;
  minCount: number;
  maxCount: number;
}

export const SMALL_RUIN_LOOT_POOL: LootEntry[] = [
  { itemId: "elden:golden_seed", weight: 28, minCount: 1, maxCount: 2 },
  { itemId: "elden:greatsword", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:misericorde", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:moonveil", weight: 10, minCount: 1, maxCount: 1 },
  { itemId: "elden:glintstone_staff", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:antspur_rapier", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:executioners_greataxe", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:bloodhounds_fang", weight: 10, minCount: 1, maxCount: 1 },
  { itemId: "elden:deaths_poker", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:winged_scythe", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:sword_of_night_and_flame", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:eleonoras_poleblade", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:bolt_of_gransax", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:raging_wolf_helmet", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:raging_wolf_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:raging_wolf_leggings", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:raging_wolf_boots", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:golden_rune_1", weight: 28, minCount: 1, maxCount: 3 },
  { itemId: "elden:golden_rune_5", weight: 14, minCount: 1, maxCount: 2 },
  { itemId: "elden:smithing_stone", weight: 24, minCount: 1, maxCount: 4 },
  { itemId: "elden:nagakiba", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:royal_greatsword", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:black_knife", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:talisman_gold_scarab", weight: 5, minCount: 1, maxCount: 1 },
  { itemId: "elden:talisman_dagger", weight: 5, minCount: 1, maxCount: 1 },
  { itemId: "elden:ash_wolves", weight: 5, minCount: 1, maxCount: 1 },
  { itemId: "elden:site_of_grace_item", weight: 14, minCount: 1, maxCount: 1 },
  { itemId: "minecraft:golden_apple", weight: 15, minCount: 1, maxCount: 2 },
  { itemId: "minecraft:diamond", weight: 12, minCount: 1, maxCount: 3 },
];

export const CHURCH_TOWER_LOOT_POOL: LootEntry[] = [
  { itemId: "elden:golden_seed", weight: 28, minCount: 1, maxCount: 2 },
  { itemId: "elden:glintstone_staff", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "elden:carian_regal_scepter", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:golden_order_seal", weight: 10, minCount: 1, maxCount: 1 },
  { itemId: "elden:dark_moon_greatsword", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:deaths_poker", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:sword_of_night_and_flame", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:winged_scythe", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:snow_witch_helmet", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:snow_witch_chestplate", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:snow_witch_leggings", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:snow_witch_boots", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:blaidd_helmet", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:blaidd_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:golden_rune_5", weight: 18, minCount: 1, maxCount: 2 },
  { itemId: "elden:hero_rune", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:smithing_stone", weight: 20, minCount: 2, maxCount: 4 },
  { itemId: "elden:scroll_discus_of_light", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:scroll_dragon_lightning", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:talisman_godfrey_icon", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:site_of_grace_item", weight: 12, minCount: 1, maxCount: 1 },
  { itemId: "minecraft:enchanted_golden_apple", weight: 6, minCount: 1, maxCount: 1 },
];

export const HIGH_TIER_LOOT_POOL: LootEntry[] = [
  { itemId: "elden:blasphemous_blade", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:ruins_greatsword", weight: 9, minCount: 1, maxCount: 1 },
  { itemId: "elden:giant_crusher", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:marikas_hammer", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:giants_red_braid", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:vykes_war_spear", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:rivers_of_blood", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:starscourge_greatsword", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:dark_moon_greatsword", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:bolt_of_gransax", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:radahn_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:radahn_leggings", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:malenia_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:maliketh_armor_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:tree_sentinel_armor_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:bull_goat_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:black_knife_armor_chestplate", weight: 7, minCount: 1, maxCount: 1 },
  { itemId: "elden:crucible_chestplate", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:crucible_helmet", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:hero_rune", weight: 16, minCount: 1, maxCount: 2 },
  { itemId: "elden:lord_rune", weight: 8, minCount: 1, maxCount: 1 },
  { itemId: "elden:smithing_stone", weight: 20, minCount: 3, maxCount: 6 },
  { itemId: "elden:talisman_erdtree_favor", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:talisman_radagon_soreseal", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:talisman_dragoncrest", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:ash_mimic", weight: 6, minCount: 1, maxCount: 1 },
  { itemId: "elden:ash_tiche", weight: 5, minCount: 1, maxCount: 1 },
  { itemId: "elden:golden_seed", weight: 18, minCount: 2, maxCount: 3 },
];
