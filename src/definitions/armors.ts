export type ArmorSlotKind = "helmet" | "chestplate" | "leggings" | "boots";

export type MinecraftArmorSlot =
  | "slot.armor.head"
  | "slot.armor.chest"
  | "slot.armor.legs"
  | "slot.armor.feet";

export interface ArmorSetDefinition {
  setId: string;
  nameJa: string;
  nameEn: string;
  shortTag: string;
  rarity: 4 | 5;
  protection: {
    helmet: number;
    chestplate: number;
    leggings: number;
    boots: number;
  };
  durabilityBase: number;
  setBonus: {
    summaryJa: string;
    vig: number;
    str: number;
    dex: number;
    int: number;
    skillDamageMult: number;
    bleedMult: number;
    frostMult: number;
    magicMult: number;
    gravityMult: number;
    passiveEffects: Array<{ effect: "resistance" | "speed" | "regeneration"; amplifier: number }>;
  };
}

export interface ArmorItemDefinition {
  id: string;
  shortId: string;
  setId: string;
  slotKind: ArmorSlotKind;
  minecraftSlot: MinecraftArmorSlot;
  protection: number;
  durability: number;
  nameJa: string;
  nameEn: string;
  rarity: 4 | 5;
}

export const ARMOR_SETS: Record<string, ArmorSetDefinition> = {
  raging_wolf: {
    setId: "raging_wolf",
    nameJa: "狼の戦鬼",
    nameEn: "Raging Wolf",
    shortTag: "§7[狼の戦鬼]",
    rarity: 4,
    protection: { helmet: 3, chestplate: 7, leggings: 5, boots: 3 },
    durabilityBase: 360,
    setBonus: {
      summaryJa: "STR/DEX/INT +3, VIG +4, 全戦技 +8%",
      vig: 4,
      str: 3,
      dex: 3,
      int: 3,
      skillDamageMult: 1.08,
      bleedMult: 1.0,
      frostMult: 1.0,
      magicMult: 1.05,
      gravityMult: 1.0,
      passiveEffects: [],
    },
  },
  radahn: {
    setId: "radahn",
    nameJa: "ラダーン将軍",
    nameEn: "General Radahn",
    shortTag: "§6[ラダーン]",
    rarity: 5,
    protection: { helmet: 4, chestplate: 8, leggings: 6, boots: 4 },
    durabilityBase: 480,
    setBonus: {
      summaryJa: "STR +8, VIG +6, 戦技/重力 +18%, 常時耐性I",
      vig: 6,
      str: 8,
      dex: 0,
      int: 2,
      skillDamageMult: 1.15,
      bleedMult: 1.0,
      frostMult: 1.0,
      magicMult: 1.0,
      gravityMult: 1.25,
      passiveEffects: [{ effect: "resistance", amplifier: 0 }],
    },
  },
  malenia: {
    setId: "malenia",
    nameJa: "マレニア",
    nameEn: "Malenia",
    shortTag: "§e[マレニア]",
    rarity: 5,
    protection: { helmet: 3, chestplate: 7, leggings: 5, boots: 3 },
    durabilityBase: 420,
    setBonus: {
      summaryJa: "DEX +8, 出血蓄積 +25%, 戦技 +12%, 常時移動速度I",
      vig: 2,
      str: 0,
      dex: 8,
      int: 0,
      skillDamageMult: 1.12,
      bleedMult: 1.25,
      frostMult: 1.0,
      magicMult: 1.0,
      gravityMult: 1.0,
      passiveEffects: [{ effect: "speed", amplifier: 0 }],
    },
  },
  maliketh_armor: {
    setId: "maliketh_armor",
    nameJa: "黒き剣",
    nameEn: "Maliketh",
    shortTag: "§c[黒き剣]",
    rarity: 5,
    protection: { helmet: 4, chestplate: 8, leggings: 6, boots: 3 },
    durabilityBase: 460,
    setBonus: {
      summaryJa: "STR +4, DEX +4, 全戦技ダメージ +20%",
      vig: 2,
      str: 4,
      dex: 4,
      int: 2,
      skillDamageMult: 1.2,
      bleedMult: 1.1,
      frostMult: 1.0,
      magicMult: 1.0,
      gravityMult: 1.0,
      passiveEffects: [],
    },
  },
  snow_witch: {
    setId: "snow_witch",
    nameJa: "雪魔女",
    nameEn: "Snow Witch",
    shortTag: "§b[雪魔女]",
    rarity: 4,
    protection: { helmet: 2, chestplate: 6, leggings: 4, boots: 2 },
    durabilityBase: 340,
    setBonus: {
      summaryJa: "INT +10, 魔術・冷気戦技 +25%, 凍傷蓄積 +25%",
      vig: 0,
      str: 0,
      dex: 2,
      int: 10,
      skillDamageMult: 1.1,
      bleedMult: 1.0,
      frostMult: 1.25,
      magicMult: 1.25,
      gravityMult: 1.0,
      passiveEffects: [],
    },
  },
  crucible: {
    setId: "crucible",
    nameJa: "坩堝の騎士",
    nameEn: "Crucible Knight",
    shortTag: "§6[坩堝]",
    rarity: 4,
    protection: { helmet: 4, chestplate: 8, leggings: 7, boots: 4 },
    durabilityBase: 520,
    setBonus: {
      summaryJa: "VIG +8, STR +4, 常時耐性II & 微再生",
      vig: 8,
      str: 4,
      dex: 0,
      int: 0,
      skillDamageMult: 1.08,
      bleedMult: 1.0,
      frostMult: 1.0,
      magicMult: 1.0,
      gravityMult: 1.0,
      passiveEffects: [
        { effect: "resistance", amplifier: 1 },
        { effect: "regeneration", amplifier: 0 },
      ],
    },
  },
};

const SLOT_META: Array<{
  slotKind: ArmorSlotKind;
  minecraftSlot: MinecraftArmorSlot;
  suffixJa: string;
  suffixEn: string;
  durabilityMult: number;
}> = [
  { slotKind: "helmet", minecraftSlot: "slot.armor.head", suffixJa: "兜", suffixEn: "Helm", durabilityMult: 0.8 },
  { slotKind: "chestplate", minecraftSlot: "slot.armor.chest", suffixJa: "鎧", suffixEn: "Armor", durabilityMult: 1.2 },
  { slotKind: "leggings", minecraftSlot: "slot.armor.legs", suffixJa: "足甲", suffixEn: "Greaves", durabilityMult: 1.05 },
  { slotKind: "boots", minecraftSlot: "slot.armor.feet", suffixJa: "具足", suffixEn: "Gauntlets", durabilityMult: 0.75 },
];

export const ARMOR_ITEMS: Record<string, ArmorItemDefinition> = {};
for (const set of Object.values(ARMOR_SETS)) {
  for (const meta of SLOT_META) {
    const shortId = `${set.setId}_${meta.slotKind}`;
    const id = `elden:${shortId}`;
    const suffixJa = set.setId === "snow_witch" && meta.slotKind === "helmet"
      ? "尖り帽子"
      : set.setId === "snow_witch" && meta.slotKind === "chestplate"
        ? "ローブ"
        : meta.suffixJa;
    const suffixEn = set.setId === "snow_witch" && meta.slotKind === "helmet"
      ? "Hat"
      : set.setId === "snow_witch" && meta.slotKind === "chestplate"
        ? "Robe"
        : meta.suffixEn;
    ARMOR_ITEMS[id] = {
      id,
      shortId,
      setId: set.setId,
      slotKind: meta.slotKind,
      minecraftSlot: meta.minecraftSlot,
      protection: set.protection[meta.slotKind],
      durability: Math.round(set.durabilityBase * meta.durabilityMult),
      nameJa: `${set.nameJa}の${suffixJa}`,
      nameEn: `${set.nameEn} ${suffixEn}`,
      rarity: set.rarity,
    };
  }
}

export const ARMOR_SET_LIST: ArmorSetDefinition[] = Object.values(ARMOR_SETS);
export const ARMOR_ITEM_LIST: ArmorItemDefinition[] = Object.values(ARMOR_ITEMS);
