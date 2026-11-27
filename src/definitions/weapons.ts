export type WeaponCategory =
  | "katana"
  | "greatsword"
  | "colossal_sword"
  | "staff"
  | "rapier"
  | "greataxe"
  | "greatspear"
  | "spear"
  | "straight_sword"
  | "twinblade"
  | "curved_greatsword";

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
  "elden:blasphemous_blade": {
    id: "elden:blasphemous_blade",
    shortId: "blasphemous_blade",
    nameJa: "冒涜の聖剣",
    nameEn: "Blasphemous Blade",
    category: "greatsword",
    baseDamage: 13,
    scaling: { str: 0.45, dex: 0.1, int: 0.35 },
    skillNameJa: "略奪の炎",
    skillCooldownSec: 5.5,
    skillDamageMultiplier: 2.25,
    loreJa: "冒涜の君主の大剣。直線の赤炎波を放ち、命中時に自身のHPを吸収回復する。",
    rarityTier: 3,
  },
  "elden:sacred_relic_sword": {
    id: "elden:sacred_relic_sword",
    shortId: "sacred_relic_sword",
    nameJa: "神の遺剣",
    nameEn: "Sacred Relic Sword",
    category: "greatsword",
    baseDamage: 13,
    scaling: { str: 0.2, dex: 0.45, int: 0.3 },
    skillNameJa: "黄金波",
    skillCooldownSec: 6.5,
    skillDamageMultiplier: 2.1,
    loreJa: "二重螺旋の黄金大剣。超広範囲を薙ぎ払う黄金衝撃波を放つ。",
    rarityTier: 3,
  },
  "elden:malikeths_black_blade": {
    id: "elden:malikeths_black_blade",
    shortId: "malikeths_black_blade",
    nameJa: "マリケスの黒き剣",
    nameEn: "Maliketh's Black Blade",
    category: "colossal_sword",
    baseDamage: 16,
    scaling: { str: 0.65, dex: 0.1, int: 0.15 },
    hitStatus: { type: "bleed", amount: 14 },
    skillNameJa: "運命の死",
    skillCooldownSec: 7.0,
    skillDamageMultiplier: 1.15,
    skillStatus: { type: "bleed", amount: 30 },
    loreJa: "死のルーンを宿す特大剣。前方に赤黒の無数斬撃領域を展開し敵を削り切る。",
    rarityTier: 3,
  },
  "elden:mohgwyns_sacred_spear": {
    id: "elden:mohgwyns_sacred_spear",
    shortId: "mohgwyns_sacred_spear",
    nameJa: "モーグウィンの聖槍",
    nameEn: "Mohgwyn's Sacred Spear",
    category: "greatspear",
    baseDamage: 12,
    scaling: { str: 0.4, dex: 0.25, int: 0.25 },
    hitStatus: { type: "bleed", amount: 26 },
    skillNameJa: "血授の儀",
    skillCooldownSec: 7.5,
    skillDamageMultiplier: 1.05,
    skillStatus: { type: "bleed", amount: 38 },
    loreJa: "血の君主の三叉槍。周囲広範囲に3連続の血炎爆発を起こし、凄まじい出血を与える。",
    rarityTier: 3,
  },
  "elden:bolt_of_gransax": {
    id: "elden:bolt_of_gransax",
    shortId: "bolt_of_gransax",
    nameJa: "グランサクスの雷",
    nameEn: "Bolt of Gransax",
    category: "spear",
    baseDamage: 11,
    scaling: { str: 0.2, dex: 0.6, int: 0.15 },
    skillNameJa: "古竜の雷槍",
    skillCooldownSec: 5.0,
    skillDamageMultiplier: 2.55,
    loreJa: "古竜の赤雷を象った槍。超長距離を貫く赤い雷槍を狙撃する。",
    rarityTier: 2,
  },
  "elden:sword_of_night_and_flame": {
    id: "elden:sword_of_night_and_flame",
    shortId: "sword_of_night_and_flame",
    nameJa: "夜と炎の剣",
    nameEn: "Sword of Night and Flame",
    category: "straight_sword",
    baseDamage: 9,
    scaling: { str: 0.15, dex: 0.15, int: 0.6 },
    skillNameJa: "夜の彗星",
    skillCooldownSec: 5.5,
    skillDamageMultiplier: 2.0,
    altSkillNameJa: "炎の薙ぎ払い",
    altSkillCooldownSec: 6.0,
    loreJa: "魔術と火の秘剣。通常使用で「魔力ビーム」、スニーク＋使用で「炎の薙ぎ払い」を放つ。",
    rarityTier: 2,
  },
  "elden:eleonoras_poleblade": {
    id: "elden:eleonoras_poleblade",
    shortId: "eleonoras_poleblade",
    nameJa: "エレオノーラの双薙刀",
    nameEn: "Eleonora's Poleblade",
    category: "twinblade",
    baseDamage: 10,
    scaling: { str: 0.1, dex: 0.58, int: 0.12 },
    hitStatus: { type: "bleed", amount: 24 },
    skillNameJa: "血刃乱舞",
    skillCooldownSec: 5.5,
    skillDamageMultiplier: 0.9,
    skillStatus: { type: "bleed", amount: 25 },
    loreJa: "血の双刃薙刀。高速で前方へ回転突進しながら4連の血刃斬撃を浴びせる。",
    rarityTier: 2,
  },
  "elden:bloodhounds_fang": {
    id: "elden:bloodhounds_fang",
    shortId: "bloodhounds_fang",
    nameJa: "猟犬の長牙",
    nameEn: "Bloodhound's Fang",
    category: "curved_greatsword",
    baseDamage: 12,
    scaling: { str: 0.35, dex: 0.5, int: 0.0 },
    hitStatus: { type: "bleed", amount: 20 },
    skillNameJa: "猟犬の剣技",
    skillCooldownSec: 4.5,
    skillDamageMultiplier: 2.15,
    skillStatus: { type: "bleed", amount: 35 },
    loreJa: "歪んだ大曲剣。鋭い斬り上げと同時に無敵を伴う後方ステップで距離を取る。",
    rarityTier: 1,
  },
};

export const WEAPON_LIST: WeaponDefinition[] = Object.values(WEAPONS);
