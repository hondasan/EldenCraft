import { EntityEquippableComponent, EquipmentSlot, Player, world } from "@minecraft/server";
import { ARMOR_ITEMS, ARMOR_SETS } from "../../definitions/armors.ts";

export interface EquippedArmorBonus {
  setId: string | null;
  setNameJa: string | null;
  shortTag: string;
  piecesCount: number;
  vig: number;
  str: number;
  dex: number;
  int: number;
  skillDamageMult: number;
  bleedMult: number;
  frostMult: number;
  magicMult: number;
  gravityMult: number;
}

const EMPTY_ARMOR_BONUS: EquippedArmorBonus = {
  setId: null,
  setNameJa: null,
  shortTag: "",
  piecesCount: 0,
  vig: 0,
  str: 0,
  dex: 0,
  int: 0,
  skillDamageMult: 1.0,
  bleedMult: 1.0,
  frostMult: 1.0,
  magicMult: 1.0,
  gravityMult: 1.0,
};

const ARMOR_SLOTS: EquipmentSlot[] = [
  EquipmentSlot.Head,
  EquipmentSlot.Chest,
  EquipmentSlot.Legs,
  EquipmentSlot.Feet,
];

function scaleMultiplier(mult: number, ratio: number): number {
  return Math.round((1 + (mult - 1) * ratio) * 1000) / 1000;
}

export function getEquippedArmorBonus(player: Player): EquippedArmorBonus {
  if (!player || !player.isValid) return { ...EMPTY_ARMOR_BONUS };

  let equippable: EntityEquippableComponent | undefined;
  try {
    equippable = player.getComponent("minecraft:equippable") as EntityEquippableComponent | undefined;
  } catch {
    return { ...EMPTY_ARMOR_BONUS };
  }
  if (!equippable) return { ...EMPTY_ARMOR_BONUS };

  const setCounts = new Map<string, number>();
  for (const slot of ARMOR_SLOTS) {
    try {
      const item = equippable.getEquipment(slot);
      if (!item) continue;
      const armorDef = ARMOR_ITEMS[item.typeId];
      if (!armorDef) continue;
      setCounts.set(armorDef.setId, (setCounts.get(armorDef.setId) ?? 0) + 1);
    } catch {
      // スロット取得失敗は無視
    }
  }

  let bestSetId: string | null = null;
  let bestCount = 0;
  let bestRarity = 0;

  for (const [setId, count] of setCounts.entries()) {
    const setDef = ARMOR_SETS[setId];
    const rarity = setDef?.rarity ?? 0;
    if (count > bestCount || (count === bestCount && rarity > bestRarity)) {
      bestSetId = setId;
      bestCount = count;
      bestRarity = rarity;
    }
  }

  if (!bestSetId || bestCount < 2) {
    return {
      ...EMPTY_ARMOR_BONUS,
      piecesCount: bestCount,
    };
  }

  const setDef = ARMOR_SETS[bestSetId];
  if (!setDef) {
    return { ...EMPTY_ARMOR_BONUS };
  }

  const bonus = setDef.setBonus;
  if (bestCount >= 4) {
    return {
      setId: setDef.setId,
      setNameJa: setDef.nameJa,
      shortTag: setDef.shortTag,
      piecesCount: 4,
      vig: bonus.vig,
      str: bonus.str,
      dex: bonus.dex,
      int: bonus.int,
      skillDamageMult: bonus.skillDamageMult,
      bleedMult: bonus.bleedMult,
      frostMult: bonus.frostMult,
      magicMult: bonus.magicMult,
      gravityMult: bonus.gravityMult,
    };
  }

  // 2〜3部位装備時は控えめな部位ボーナスのみ付与
  const partialRatio = bestCount === 3 ? 0.5 : 0.25;
  return {
    setId: setDef.setId,
    setNameJa: setDef.nameJa,
    shortTag: "",
    piecesCount: bestCount,
    vig: Math.floor(bonus.vig * partialRatio),
    str: Math.floor(bonus.str * partialRatio),
    dex: Math.floor(bonus.dex * partialRatio),
    int: Math.floor(bonus.int * partialRatio),
    skillDamageMult: scaleMultiplier(bonus.skillDamageMult, partialRatio),
    bleedMult: scaleMultiplier(bonus.bleedMult, partialRatio),
    frostMult: scaleMultiplier(bonus.frostMult, partialRatio),
    magicMult: scaleMultiplier(bonus.magicMult, partialRatio),
    gravityMult: scaleMultiplier(bonus.gravityMult, partialRatio),
  };
}

export function tickArmorSetEffects(): void {
  for (const player of world.getAllPlayers()) {
    if (!player.isValid) continue;

    const armorBonus = getEquippedArmorBonus(player);
    if (armorBonus.piecesCount < 4 || !armorBonus.setId) continue;

    const setDef = ARMOR_SETS[armorBonus.setId];
    if (!setDef) continue;

    for (const passive of setDef.setBonus.passiveEffects) {
      try {
        player.addEffect(passive.effect, 60, {
          amplifier: passive.amplifier,
          showParticles: false,
        });
      } catch {
        // 無視
      }
    }
  }
}
