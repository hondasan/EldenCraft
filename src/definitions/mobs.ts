export interface MobDefinition {
  id: string;
  shortId: string;
  nameJa: string;
  nameEn: string;
  isBoss: boolean;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  scale: number;
  collisionWidth: number;
  collisionHeight: number;
  runeReward: number;
  statusResistance: {
    bleed: number;
    frostbite: number;
    scarlet_rot: number;
  };
  altarBlockId?: string;
  ruinId?: string;
  guaranteedDrops?: string[];
  rareDrop?: {
    itemId: string;
    chance: number;
  };
}

export const ELDEN_MOBS: Record<string, MobDefinition> = {
  "elden:banished_knight": {
    id: "elden:banished_knight",
    shortId: "banished_knight",
    nameJa: "失地騎士",
    nameEn: "Banished Knight",
    isBoss: false,
    maxHealth: 75,
    attackDamage: 9,
    moveSpeed: 0.27,
    scale: 1.12,
    collisionWidth: 0.75,
    collisionHeight: 2.1,
    runeReward: 320,
    statusResistance: { bleed: 90, frostbite: 90, scarlet_rot: 90 },
    rareDrop: { itemId: "elden:golden_seed", chance: 0.08 },
  },
  "elden:omenkiller": {
    id: "elden:omenkiller",
    shortId: "omenkiller",
    nameJa: "忌み潰し",
    nameEn: "Omenkiller",
    isBoss: false,
    maxHealth: 95,
    attackDamage: 11,
    moveSpeed: 0.26,
    scale: 1.2,
    collisionWidth: 0.85,
    collisionHeight: 2.25,
    runeReward: 440,
    statusResistance: { bleed: 100, frostbite: 100, scarlet_rot: 95 },
    rareDrop: { itemId: "elden:executioners_greataxe", chance: 0.14 },
  },
  "elden:cleanrot_knight": {
    id: "elden:cleanrot_knight",
    shortId: "cleanrot_knight",
    nameJa: "腐敗の騎士",
    nameEn: "Cleanrot Knight",
    isBoss: false,
    maxHealth: 85,
    attackDamage: 10,
    moveSpeed: 0.29,
    scale: 1.1,
    collisionWidth: 0.72,
    collisionHeight: 2.1,
    runeReward: 380,
    statusResistance: { bleed: 90, frostbite: 85, scarlet_rot: 160 },
    rareDrop: { itemId: "elden:antspur_rapier", chance: 0.14 },
  },
  "elden:margit": {
    id: "elden:margit",
    shortId: "margit",
    nameJa: "忌み鬼、マルギット",
    nameEn: "Margit, the Fell Omen",
    isBoss: true,
    maxHealth: 350,
    attackDamage: 12,
    moveSpeed: 0.30,
    scale: 1.35,
    collisionWidth: 1.1,
    collisionHeight: 2.9,
    runeReward: 4500,
    statusResistance: { bleed: 130, frostbite: 130, scarlet_rot: 120 },
    altarBlockId: "elden:altar_margit",
    ruinId: "stormveil_gate",
    guaranteedDrops: ["elden:golden_seed", "elden:dark_moon_greatsword"],
  },
  "elden:maliketh": {
    id: "elden:maliketh",
    shortId: "maliketh",
    nameJa: "黒き剣のマリケス",
    nameEn: "Maliketh, the Black Blade",
    isBoss: true,
    maxHealth: 650,
    attackDamage: 16,
    moveSpeed: 0.35,
    scale: 1.4,
    collisionWidth: 1.2,
    collisionHeight: 3.1,
    runeReward: 12000,
    statusResistance: { bleed: 160, frostbite: 160, scarlet_rot: 150 },
    altarBlockId: "elden:altar_maliketh",
    ruinId: "farum_azula",
    guaranteedDrops: ["elden:golden_seed", "elden:rivers_of_blood", "elden:hand_of_malenia"],
  },
  "elden:elden_beast": {
    id: "elden:elden_beast",
    shortId: "elden_beast",
    nameJa: "エルデの獣",
    nameEn: "Elden Beast",
    isBoss: true,
    maxHealth: 1000,
    attackDamage: 18,
    moveSpeed: 0.32,
    scale: 1.6,
    collisionWidth: 1.8,
    collisionHeight: 4.2,
    runeReward: 28000,
    statusResistance: { bleed: 240, frostbite: 220, scarlet_rot: 220 },
    altarBlockId: "elden:altar_elden_beast",
    ruinId: "erdtree_sanctuary",
    guaranteedDrops: ["elden:golden_seed", "elden:hand_of_malenia"],
  },
};

export const VANILLA_RUNE_TABLE: Record<string, number> = {
  "minecraft:zombie": 45,
  "minecraft:husk": 50,
  "minecraft:drowned": 50,
  "minecraft:skeleton": 55,
  "minecraft:stray": 60,
  "minecraft:creeper": 65,
  "minecraft:spider": 45,
  "minecraft:cave_spider": 55,
  "minecraft:enderman": 110,
  "minecraft:witch": 95,
  "minecraft:pillager": 80,
  "minecraft:vindicator": 120,
  "minecraft:evoker": 250,
  "minecraft:ravager": 380,
  "minecraft:blaze": 120,
  "minecraft:wither_skeleton": 140,
  "minecraft:piglin": 70,
  "minecraft:piglin_brute": 180,
  "minecraft:hoglin": 120,
  "minecraft:warden": 1500,
  "minecraft:wither": 5000,
  "minecraft:ender_dragon": 8000,
};

export const BOSS_LIST: MobDefinition[] = Object.values(ELDEN_MOBS).filter((m) => m.isBoss);
export const MINION_LIST: MobDefinition[] = Object.values(ELDEN_MOBS).filter((m) => !m.isBoss);
