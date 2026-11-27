export type WeaponCategory = "katana" | "greatsword" | "colossal_sword" | "staff" | "rapier" | "greataxe";
export type StatusEffectType = "bleed" | "frostbite" | "scarlet_rot";

export interface WeaponDefinition {
  id: string;
  shortId: string;
  nameJa: string;
  nameEn: string;
  category: WeaponCategory;
  baseDamage: number;
  scaling: {
    str: number;
    dex: number;
    int: number;
  };
  hitStatus?: {
    type: StatusEffectType;
    amount: number;
  };
  skillNameJa: string;
  skillCooldownSec: number;
  skillDamageMultiplier: number;
  skillStatus?: {
    type: StatusEffectType;
    amount: number;
  };
  altSkillNameJa?: string;
  altSkillCooldownSec?: number;
  loreJa: string;
  rarityTier: 1 | 2 | 3;
}

export const WEAPONS: Record<string, WeaponDefinition> = {
  "elden:moonveil": {
    id: "elden:moonveil",
    shortId: "moonveil",
    nameJa: "名刀月隠",
    nameEn: "Moonveil",
    category: "katana",
    baseDamage: 9,
    scaling: { str: 0.05, dex: 0.35, int: 0.45 },
    hitStatus: { type: "bleed", amount: 18 },
    skillNameJa: "居合・光波",
    skillCooldownSec: 4.0,
    skillDamageMultiplier: 1.9,
    skillStatus: { type: "bleed", amount: 38 },
    loreJa: "魔術剣士の銘刀。使用で蒼い貫通光波を放ち、出血を蓄積する。",
    rarityTier: 1,
  },
  "elden:rivers_of_blood": {
    id: "elden:rivers_of_blood",
    shortId: "rivers_of_blood",
    nameJa: "屍山血河",
    nameEn: "Rivers of Blood",
    category: "katana",
    baseDamage: 10,
    scaling: { str: 0.05, dex: 0.55, int: 0.1 },
    hitStatus: { type: "bleed", amount: 28 },
    skillNameJa: "死屍累々",
    skillCooldownSec: 5.0,
    skillDamageMultiplier: 0.95,
    skillStatus: { type: "bleed", amount: 26 },
    loreJa: "呪われた血の刀。使用で前方3連の血刃を放ち、強烈な出血をもたらす。",
    rarityTier: 2,
  },
  "elden:dark_moon_greatsword": {
    id: "elden:dark_moon_greatsword",
    shortId: "dark_moon_greatsword",
    nameJa: "暗月の大剣",
    nameEn: "Dark Moon Greatsword",
    category: "greatsword",
    baseDamage: 12,
    scaling: { str: 0.3, dex: 0.1, int: 0.5 },
    hitStatus: { type: "frostbite", amount: 22 },
    skillNameJa: "月光剣",
    skillCooldownSec: 4.5,
    skillDamageMultiplier: 2.1,
    skillStatus: { type: "frostbite", amount: 55 },
    loreJa: "永遠の女王が授ける魔術大剣。使用で冷気の斬撃波を飛ばす。",
    rarityTier: 2,
  },
  "elden:starscourge_greatsword": {
    id: "elden:starscourge_greatsword",
    shortId: "starscourge_greatsword",
    nameJa: "星砕きの大剣",
    nameEn: "Starscourge Greatsword",
    category: "colossal_sword",
    baseDamage: 14,
    scaling: { str: 0.55, dex: 0.05, int: 0.3 },
    skillNameJa: "星呼び",
    skillCooldownSec: 7.0,
    skillDamageMultiplier: 2.4,
    loreJa: "星を砕いた将軍の特大剣。使用で周囲の敵を引き寄せ重力爆発を起こす。",
    rarityTier: 2,
  },
  "elden:hand_of_malenia": {
    id: "elden:hand_of_malenia",
    shortId: "hand_of_malenia",
    nameJa: "マレニアの義手刀",
    nameEn: "Hand of Malenia",
    category: "katana",
    baseDamage: 12,
    scaling: { str: 0.1, dex: 0.7, int: 0.0 },
    hitStatus: { type: "bleed", amount: 24 },
    skillNameJa: "水鳥乱舞",
    skillCooldownSec: 8.0,
    skillDamageMultiplier: 1.05,
    skillStatus: { type: "bleed", amount: 22 },
    loreJa: "腐敗の女神の黄金刀。使用で3段階の高速突進連撃を繰り出す。",
    rarityTier: 3,
  },
  "elden:glintstone_staff": {
    id: "elden:glintstone_staff",
    shortId: "glintstone_staff",
    nameJa: "輝石の杖",
    nameEn: "Glintstone Staff",
    category: "staff",
    baseDamage: 5,
    scaling: { str: 0.0, dex: 0.05, int: 0.75 },
    skillNameJa: "輝石の礫",
    skillCooldownSec: 1.2,
    skillDamageMultiplier: 1.7,
    altSkillNameJa: "彗星アズール",
    altSkillCooldownSec: 10.0,
    loreJa: "魔術の触媒。通常使用で「輝石の礫」、スニーク＋使用で「彗星アズール」を発動。",
    rarityTier: 1,
  },
  "elden:antspur_rapier": {
    id: "elden:antspur_rapier",
    shortId: "antspur_rapier",
    nameJa: "蟻棘のレイピア",
    nameEn: "Antspur Rapier",
    category: "rapier",
    baseDamage: 8,
    scaling: { str: 0.1, dex: 0.55, int: 0.05 },
    hitStatus: { type: "scarlet_rot", amount: 26 },
    skillNameJa: "腐敗の突き",
    skillCooldownSec: 5.0,
    skillDamageMultiplier: 1.75,
    skillStatus: { type: "scarlet_rot", amount: 55 },
    loreJa: "朱い腐敗を帯びた刺剣。使用で前方へ貫通突進し腐敗の霧を残す。",
    rarityTier: 1,
  },
  "elden:executioners_greataxe": {
    id: "elden:executioners_greataxe",
    shortId: "executioners_greataxe",
    nameJa: "断胴の大鉈",
    nameEn: "Executioner's Greataxe",
    category: "greataxe",
    baseDamage: 15,
    scaling: { str: 0.75, dex: 0.05, int: 0.0 },
    skillNameJa: "獅子斬り",
    skillCooldownSec: 5.5,
    skillDamageMultiplier: 2.6,
    loreJa: "重厚な処刑人の大鉈。跳躍からの一撃は敵の体勢を大きく崩す。",
    rarityTier: 1,
  },
};

export const WEAPON_LIST: WeaponDefinition[] = Object.values(WEAPONS);
