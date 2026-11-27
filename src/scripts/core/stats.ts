import { Player } from "@minecraft/server";
import { WeaponDefinition } from "../../definitions/weapons.ts";
import { PlayerStats, getPlayerStats, setPlayerStats } from "./storage.ts";

export function getNextLevelCost(level: number): number {
  return Math.floor(150 + Math.pow(level, 1.85) * 42);
}

export function addRunes(player: Player, amount: number): PlayerStats {
  const stats = getPlayerStats(player);
  stats.runes = Math.max(0, stats.runes + Math.floor(amount));
  setPlayerStats(player, stats);
  return stats;
}

export function getDodgeCooldownTicks(stats: PlayerStats): number {
  // 基本 1.8秒 (36 tick)、技量 10→40 に応じて最短 0.95秒 (19 tick)
  const dexBonus = Math.max(0, stats.dex - 10);
  return Math.max(19, Math.round(36 - dexBonus * 0.55));
}

export function getStatusBonusMultiplier(stats: PlayerStats): number {
  const intBonus = Math.max(0, stats.int - 10);
  const dexBonus = Math.max(0, stats.dex - 10);
  return 1 + intBonus * 0.015 + dexBonus * 0.008;
}

export function calculateWeaponBonusDamage(stats: PlayerStats, weapon: WeaponDefinition): number {
  const strExtra = Math.max(0, stats.str - 10) * weapon.scaling.str * 0.65;
  const dexExtra = Math.max(0, stats.dex - 10) * weapon.scaling.dex * 0.65;
  const intExtra = Math.max(0, stats.int - 10) * weapon.scaling.int * 0.65;
  return Math.round((strExtra + dexExtra + intExtra) * 10) / 10;
}

export function calculateSkillDamage(stats: PlayerStats, weapon: WeaponDefinition): number {
  const totalAttack = weapon.baseDamage + calculateWeaponBonusDamage(stats, weapon);
  return Math.max(4, Math.round(totalAttack * weapon.skillDamageMultiplier));
}

export function applyVitalityHealthBoost(player: Player): void {
  const stats = getPlayerStats(player);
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
