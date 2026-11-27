export interface ConsumableRuneDef {
  itemId: string;
  shortId: string;
  amount: number;
  nameJa: string;
  nameEn: string;
}

export const CONSUMABLE_RUNES: ConsumableRuneDef[] = [
  {
    itemId: "elden:golden_rune_1",
    shortId: "golden_rune_1",
    amount: 400,
    nameJa: "黄金のルーン【1】",
    nameEn: "Golden Rune [1]",
  },
  {
    itemId: "elden:golden_rune_5",
    shortId: "golden_rune_5",
    amount: 1800,
    nameJa: "黄金のルーン【5】",
    nameEn: "Golden Rune [5]",
  },
  {
    itemId: "elden:hero_rune",
    shortId: "hero_rune",
    amount: 5000,
    nameJa: "英雄のルーン",
    nameEn: "Hero's Rune",
  },
  {
    itemId: "elden:lord_rune",
    shortId: "lord_rune",
    amount: 12000,
    nameJa: "王のルーン",
    nameEn: "Lord's Rune",
  },
];

export type SpiritAshId = "wolves" | "mimic" | "tiche";

export interface SpiritAshDefinition {
  id: SpiritAshId;
  itemId: string;
  shortId: string;
  entityId: string;
  entityShortId: string;
  spawnCount: number;
  nameJa: string;
  nameEn: string;
  baseHp: number;
  baseDamage: number;
  descriptionJa: string;
}

export const SPIRIT_ASHES: Record<SpiritAshId, SpiritAshDefinition> = {
  wolves: {
    id: "wolves",
    itemId: "elden:ash_wolves",
    shortId: "ash_wolves",
    entityId: "elden:spirit_wolf",
    entityShortId: "spirit_wolf",
    spawnCount: 3,
    nameJa: "はぐれ狼の遺灰",
    nameEn: "Lone Wolf Ashes",
    baseHp: 55,
    baseDamage: 7,
    descriptionJa: "3体の霊体狼を呼び出し、素早い連携で敵の注意を引く。",
  },
  mimic: {
    id: "mimic",
    itemId: "elden:ash_mimic",
    shortId: "ash_mimic",
    entityId: "elden:spirit_mimic",
    entityShortId: "spirit_mimic",
    spawnCount: 1,
    nameJa: "写し身の雫の遺灰",
    nameEn: "Mimic Tear Ashes",
    baseHp: 220,
    baseDamage: 14,
    descriptionJa: "極めてタフな銀雫の騎士霊体を召喚し、強敵と正面から殴り合う。",
  },
  tiche: {
    id: "tiche",
    itemId: "elden:ash_tiche",
    shortId: "ash_tiche",
    entityId: "elden:spirit_tiche",
    entityShortId: "spirit_tiche",
    spawnCount: 1,
    nameJa: "黒き刃、ティシーの遺灰",
    nameEn: "Black Knife Tiche Ashes",
    baseHp: 170,
    baseDamage: 17,
    descriptionJa: "死のルーンの斬撃波を放つ最高峰の暗殺者霊体を召喚する。",
  },
};

export const SPIRIT_ASH_LIST: SpiritAshDefinition[] = Object.values(SPIRIT_ASHES);

export interface NpcDefinition {
  id: string;
  shortId: string;
  nameJa: string;
  nameEn: string;
  location: "roundtable" | "world";
}

export const ELDEN_NPCS: NpcDefinition[] = [
  { id: "elden:npc_melina", shortId: "npc_melina", nameJa: "メリナ", nameEn: "Melina", location: "roundtable" },
  { id: "elden:npc_hewg", shortId: "npc_hewg", nameJa: "鍛冶師ヒューグ", nameEn: "Smithing Master Hewg", location: "roundtable" },
  { id: "elden:npc_roderika", shortId: "npc_roderika", nameJa: "調霊師ローデリカ", nameEn: "Spirit Tuner Roderika", location: "roundtable" },
  { id: "elden:npc_twin_maidens", shortId: "npc_twin_maidens", nameJa: "双子の老婆", nameEn: "Twin Maiden Husks", location: "roundtable" },
  { id: "elden:npc_gideon", shortId: "npc_gideon", nameJa: "百智卿ギデオン", nameEn: "Sir Gideon Ofnir", location: "roundtable" },
  { id: "elden:npc_ranni", shortId: "npc_ranni", nameJa: "魔女ラニ", nameEn: "Ranni the Witch", location: "world" },
  { id: "elden:npc_alexander", shortId: "npc_alexander", nameJa: "鉄拳アレキサンダー", nameEn: "Iron Fist Alexander", location: "world" },
  { id: "elden:npc_kale", shortId: "npc_kale", nameJa: "放浪の商人カーレ", nameEn: "Merchant Kale", location: "world" },
];

export const MAX_WEAPON_UPGRADE = 10;
export const MAX_SPIRIT_UPGRADE = 5;

export function getUpgradeDamageMultiplier(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_WEAPON_UPGRADE, Math.floor(level)));
  return 1 + clamped * 0.08;
}

export function getUpgradeCost(currentLevel: number): { stones: number; runes: number } {
  const lv = Math.max(0, Math.min(MAX_WEAPON_UPGRADE - 1, Math.floor(currentLevel)));
  return {
    stones: 1 + Math.floor(lv / 2),
    runes: 300 + lv * 350,
  };
}
