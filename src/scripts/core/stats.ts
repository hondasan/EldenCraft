import { ItemStack, Player } from "@minecraft/server";
import { getUpgradeDamageMultiplier } from "../../definitions/items.ts";
import { StatusEffectType, WeaponDefinition } from "../../definitions/weapons.ts";
import { EquippedArmorBonus, getEquippedArmorBonus } from "./armor.ts";
import { PlayerStats, getPlayerStats, setPlayerStats } from "./storage.ts";
import { EquippedTalismanBonus, getEquippedTalismanBonus } from "./talismans.ts";
import { getWeaponUpgradeLevel } from "./upgrade.ts";

const MAGIC_WEAPON_IDS = new Set<string>([
  "elden:glintstone_staff",
  "elden:carian_regal_scepter",
  "elden:dark_moon_greatsword",
  "elden:royal_greatsword",
  "elden:deaths_poker",
  "elden:moonveil",
  "elden:sword_of_night_and_flame",
]);

const GRAVITY_WEAPON_IDS = new Set<string>([
  "elden:starscourge_greatsword",
  "elden:ruins_greatsword",
]);

function resolveArmorBonus(armorOrPlayer?: EquippedArmorBonus | Player): EquippedArmorBonus | undefined {
  if (!armorOrPlayer) return undefined;
  if (armorOrPlayer instanceof Player) {
    return getEquippedArmorBonus(armorOrPlayer);
  }
  return armorOrPlayer;
}

function resolveTalismanBonus(
  talismanOrPlayer?: EquippedTalismanBonus | Player,
  armorOrPlayer?: EquippedArmorBonus | Player
): EquippedTalismanBonus | undefined {
  if (talismanOrPlayer instanceof Player) {
    return getEquippedTalismanBonus(talismanOrPlayer);
  }
  if (talismanOrPlayer) {
    return talismanOrPlayer;
  }
  if (armorOrPlayer instanceof Player) {
    return getEquippedTalismanBonus(armorOrPlayer);
  }
  return undefined;
}

export function getNextLevelCost(level: number): number {
  return Math.floor(150 + Math.pow(level, 1.85) * 42);
}

export function addRunes(player: Player, amount: number): PlayerStats {
  const stats = getPlayerStats(player);
  stats.runes = Math.max(0, stats.runes + Math.floor(amount));
  setPlayerStats(player, stats);
  return stats;
}

export function getEffectivePlayerStats(player: Player): PlayerStats {
  const base = getPlayerStats(player);
  const armor = getEquippedArmorBonus(player);
  const talisman = getEquippedTalismanBonus(player);
  return {
    level: base.level,
    runes: base.runes,
    vig: base.vig + armor.vig + talisman.vig,
    str: base.str + armor.str + talisman.str,
    dex: base.dex + armor.dex + talisman.dex,
    int: base.int + armor.int + talisman.int,
  };
}

export function getDodgeCooldownTicks(stats: PlayerStats): number {
  // 基本 1.8秒 (36 tick)、技量 10→40 に応じて最短 0.95秒 (19 tick)
  const dexBonus = Math.max(0, stats.dex - 10);
  return Math.max(19, Math.round(36 - dexBonus * 0.55));
}

export function getStatusBonusMultiplier(
  stats: PlayerStats,
  armorOrPlayer?: EquippedArmorBonus | Player,
  statusType?: StatusEffectType,
  talismanOrPlayer?: EquippedTalismanBonus | Player
): number {
  const armor = resolveArmorBonus(armorOrPlayer);
  const talisman = resolveTalismanBonus(talismanOrPlayer, armorOrPlayer);
  const effInt = stats.int + (armor?.int ?? 0) + (talisman?.int ?? 0);
  const effDex = stats.dex + (armor?.dex ?? 0) + (talisman?.dex ?? 0);
  const intBonus = Math.max(0, effInt - 10);
  const dexBonus = Math.max(0, effDex - 10);
  let mult = 1 + intBonus * 0.015 + dexBonus * 0.008;
  if (armor) {
    if (statusType === "bleed") {
      mult *= armor.bleedMult;
    } else if (statusType === "frostbite") {
      mult *= armor.frostMult;
    }
  }
  if (talisman && statusType === "bleed") {
    mult *= talisman.bleedMult;
  }
  return mult;
}

export function calculateWeaponBonusDamage(
  stats: PlayerStats,
  weapon: WeaponDefinition,
  armorOrPlayer?: EquippedArmorBonus | Player,
  itemStack?: ItemStack,
  talismanOrPlayer?: EquippedTalismanBonus | Player
): number {
  const armor = resolveArmorBonus(armorOrPlayer);
  const talisman = resolveTalismanBonus(talismanOrPlayer, armorOrPlayer);
  const effStr = stats.str + (armor?.str ?? 0) + (talisman?.str ?? 0);
  const effDex = stats.dex + (armor?.dex ?? 0) + (talisman?.dex ?? 0);
  const effInt = stats.int + (armor?.int ?? 0) + (talisman?.int ?? 0);

  const strExtra = Math.max(0, effStr - 10) * weapon.scaling.str * 0.65;
  const dexExtra = Math.max(0, effDex - 10) * weapon.scaling.dex * 0.65;
  const magicMult = armor && MAGIC_WEAPON_IDS.has(weapon.id) ? armor.magicMult : 1.0;
  const intExtra = Math.max(0, effInt - 10) * weapon.scaling.int * 0.65 * magicMult;
  const rawBonus = strExtra + dexExtra + intExtra;
  const upgradeMult = getUpgradeDamageMultiplier(getWeaponUpgradeLevel(itemStack));
  const totalWithUpgrade = (weapon.baseDamage + rawBonus) * upgradeMult;
  return Math.round((totalWithUpgrade - weapon.baseDamage) * 10) / 10;
}

export function calculateSkillDamage(
  stats: PlayerStats,
  weapon: WeaponDefinition,
  armorOrPlayer?: EquippedArmorBonus | Player,
  itemStack?: ItemStack,
  talismanOrPlayer?: EquippedTalismanBonus | Player
): number {
  const armor = resolveArmorBonus(armorOrPlayer);
  const talisman = resolveTalismanBonus(talismanOrPlayer, armorOrPlayer);
  const totalAttack =
    weapon.baseDamage + calculateWeaponBonusDamage(stats, weapon, armor, itemStack, talisman);
  let skillMult = weapon.skillDamageMultiplier;
  if (armor) {
    skillMult *= armor.skillDamageMult;
    if (MAGIC_WEAPON_IDS.has(weapon.id)) {
      skillMult *= armor.magicMult;
    }
    if (GRAVITY_WEAPON_IDS.has(weapon.id)) {
      skillMult *= armor.gravityMult;
    }
  }
  if (talisman) {
    skillMult *= talisman.skillDamageMult;
    if (
      MAGIC_WEAPON_IDS.has(weapon.id) ||
      weapon.category === "staff" ||
      weapon.category === "seal"
    ) {
      skillMult *= talisman.incantationMagicMult;
    }
  }
  return Math.max(4, Math.round(totalAttack * skillMult));
}

export function applyVitalityHealthBoost(player: Player): void {
  const stats = getEffectivePlayerStats(player);
  // VIG 10=基本HP20, 4ごとにHealth Boost +1段 (+4HP)
  const vigSteps = Math.floor(Math.max(0, stats.vig - 10) / 4);
  const amplifier = Math.min(10, vigSteps);
  if (amplifier <= 0) return;
  try {
    player.addEffect("health_boost", 20 * 60 * 30, {
      amplifier: amplifier - 1,
      showParticles: false,
    });
  } catch {
    // 無視
  }
}

export function getStatRankLabel(key: "vig" | "str" | "dex" | "int"): string {
  switch (key) {
    case "vig":
      return "生命力 (最大HP上昇)";
    case "str":
      return "筋力 (大剣・大斧強化)";
    case "dex":
      return "技量 (刀・刺剣・回避強化)";
    case "int":
      return "知力 (魔術・属性戦技・状態異常強化)";
  }
}
