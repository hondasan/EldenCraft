import { Entity, EntityDamageCause, ItemStack, Player, system, world } from "@minecraft/server";
import { ARMOR_SETS } from "../../definitions/armors.ts";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { WEAPONS, type WeaponDefinition } from "../../definitions/weapons.ts";
import { EquippedArmorBonus, getEquippedArmorBonus } from "./armor.ts";
import { calculateWeaponBonusDamage } from "./stats.ts";
import { getDamageTakenMultiplier } from "./statusEffects.ts";
import { getPlayerStats } from "./storage.ts";
import { getEquippedTalismanBonus } from "./talismans.ts";

interface EntityPoiseRecord {
  poise: number;
  stanceBrokenUntilTick: number;
  critCooldownUntilTick: number;
  lastPoiseHitTick: number;
}

interface CritBannerRecord {
  text: string;
  untilTick: number;
}

const STANCE_BREAK_DURATION_TICKS = 70; // 3.5秒
const CRIT_COOLDOWN_TICKS = 24; // 1.2秒
const PLAYER_CRIT_INVULN_TICKS = 16; // 0.8秒
const DEFAULT_POISE_MAX = 50;
const POISE_RECOVERY_DELAY_TICKS = 80; // 非攻撃4秒後に回復開始
const POISE_RECOVERY_PER_TICK_CALL = 3; // 6 tick ごとに3回復

const poiseMap = new Map<string, EntityPoiseRecord>();
const recentCritBannerMap = new Map<string, CritBannerRecord>();

function isValidPoiseTarget(entity: Entity): boolean {
  if (!entity || !entity.isValid) return false;
  if (entity instanceof Player || entity.typeId === "minecraft:player") return false;
  if (
    entity.typeId === "elden:lost_runes" ||
    entity.typeId === "minecraft:item" ||
    entity.typeId === "minecraft:xp_orb" ||
    entity.typeId === "minecraft:armor_stand"
  ) {
    return false;
  }
  try {
    return entity.getComponent("minecraft:health") !== undefined;
  } catch {
    return false;
  }
}

function getOrCreatePoiseRecord(entityId: string): EntityPoiseRecord {
  let rec = poiseMap.get(entityId);
  if (!rec) {
    rec = {
      poise: 0,
      stanceBrokenUntilTick: 0,
      critCooldownUntilTick: 0,
      lastPoiseHitTick: system.currentTick,
    };
    poiseMap.set(entityId, rec);
  }
  return rec;
}

function getHeldWeaponItem(player: Player): ItemStack | undefined {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    return inv?.getItem(player.selectedSlotIndex);
  } catch {
    return undefined;
  }
}

function getHeldWeaponDefinition(player: Player): WeaponDefinition | undefined {
  const held = getHeldWeaponItem(player);
  return held ? WEAPONS[held.typeId] : undefined;
}

function getArmorCritMult(armorBonus: EquippedArmorBonus): number {
  const direct = (armorBonus as { critMult?: number }).critMult;
  if (typeof direct === "number") return direct;
  if (!armorBonus.setId || armorBonus.piecesCount < 2) return 1.0;
  const raw = ARMOR_SETS[armorBonus.setId]?.setBonus.critMult ?? 1.0;
  if (raw === 1.0) return 1.0;
  if (armorBonus.piecesCount >= 4) return raw;
  const ratio = armorBonus.piecesCount === 3 ? 0.5 : 0.25;
  return 1 + (raw - 1) * ratio;
}

export function isStanceBroken(entity: Entity): boolean {
  if (!entity || !entity.isValid) return false;
  const rec = poiseMap.get(entity.id);
  if (!rec) return false;
  return rec.stanceBrokenUntilTick > system.currentTick;
}

export function applyPoiseDamage(target: Entity, amount: number, attacker?: Player): void {
  if (!isValidPoiseTarget(target) || amount <= 0) return;

  const now = system.currentTick;
  const rec = getOrCreatePoiseRecord(target.id);
  if (rec.stanceBrokenUntilTick > now) return;
  if (rec.critCooldownUntilTick > now) return;

  const mobDef = ELDEN_MOBS[target.typeId];
  const poiseMax = mobDef?.poiseMax ?? DEFAULT_POISE_MAX;

  rec.poise += amount;
  rec.lastPoiseHitTick = now;

  if (rec.poise < poiseMax) return;

  rec.poise = poiseMax;
  rec.stanceBrokenUntilTick = now + STANCE_BREAK_DURATION_TICKS;

  try {
    target.addEffect("slowness", STANCE_BREAK_DURATION_TICKS, {
      amplifier: 4,
      showParticles: false,
    });
    target.addEffect("weakness", STANCE_BREAK_DURATION_TICKS, {
      amplifier: 1,
      showParticles: false,
    });
  } catch {
    // 無視
  }

  const loc = {
    x: target.location.x,
    y: target.location.y + 1.0,
    z: target.location.z,
  };
  try {
    target.dimension.spawnParticle("elden:stance_break_ring", loc);
    target.dimension.playSound("random.anvil_land", loc, { pitch: 0.65, volume: 1.0 });
    target.dimension.playSound("mob.iron_golem.hurt", loc, { pitch: 0.7, volume: 0.9 });
  } catch {
    // 無視
  }

  const mobName = mobDef?.nameJa ?? "敵";
  const notice = `§6§l[体勢崩し] §r§e${mobName} の体勢を崩した！致命の一撃の好機！`;
  const notifiedIds = new Set<string>();
  try {
    const nearbyPlayers = target.dimension.getPlayers({
      location: target.location,
      maxDistance: 18,
    });
    for (const p of nearbyPlayers) {
      if (!p.isValid) continue;
      notifiedIds.add(p.id);
      p.sendMessage(notice);
    }
  } catch {
    // 無視
  }
  if (attacker && attacker.isValid && !notifiedIds.has(attacker.id)) {
    try {
      attacker.sendMessage(notice);
    } catch {
      // 無視
    }
  }
}

export function tryExecuteCriticalHit(
  player: Player,
  target: Entity,
  weapon?: WeaponDefinition
): boolean {
  if (!player || !player.isValid) return false;
  if (!isValidPoiseTarget(target)) return false;

  const now = system.currentTick;
  const existingRec = poiseMap.get(target.id);
  if (existingRec && existingRec.critCooldownUntilTick > now) {
    return false;
  }

  const dx = player.location.x - target.location.x;
  const dy = player.location.y - target.location.y;
  const dz = player.location.z - target.location.z;
  const dist = Math.hypot(dx, dy, dz);

  const stanceBroken = isStanceBroken(target) && dist <= 3.5;

  let isBackstab = false;
  const isBoss = ELDEN_MOBS[target.typeId]?.isBoss ?? false;
  if (!stanceBroken && !isBoss && dist <= 2.7) {
    try {
      const view = target.getViewDirection();
      const viewHorizLen = Math.hypot(view.x, view.z);
      const toPlayerHorizLen = Math.hypot(dx, dz);
      if (viewHorizLen > 0.001 && toPlayerHorizLen > 0.001) {
        const dot =
          (view.x / viewHorizLen) * (dx / toPlayerHorizLen) +
          (view.z / viewHorizLen) * (dz / toPlayerHorizLen);
        if (dot <= -0.35) {
          isBackstab = true;
        }
      }
    } catch {
      // 無視
    }
  }

  if (!stanceBroken && !isBackstab) return false;

  // 体勢崩し解除＋クールダウン保護(1.2s)
  const rec = getOrCreatePoiseRecord(target.id);
  rec.stanceBrokenUntilTick = 0;
  rec.poise = 0;
  rec.critCooldownUntilTick = now + CRIT_COOLDOWN_TICKS;
  rec.lastPoiseHitTick = now;

  const heldItem = getHeldWeaponItem(player);
  const resolvedWeapon = weapon ?? getHeldWeaponDefinition(player);
  const stats = getPlayerStats(player);
  const armorBonus = getEquippedArmorBonus(player);
  const talismanBonus = getEquippedTalismanBonus(player);
  const normalAttack = resolvedWeapon
    ? resolvedWeapon.baseDamage +
      calculateWeaponBonusDamage(stats, resolvedWeapon, armorBonus, heldItem, talismanBonus)
    : 4 + Math.max(0, stats.str + armorBonus.str + talismanBonus.str - 10) * 0.4;

  const armorCritMult = getArmorCritMult(armorBonus);
  const critMultiplier =
    3.2 * (resolvedWeapon?.critMultiplier ?? 1.0) * talismanBonus.critMult * armorCritMult;
  const takenMult = getDamageTakenMultiplier(target);
  const dmg = Math.max(1, Math.round(normalAttack * critMultiplier * takenMult));

  try {
    target.applyDamage(dmg, {
      cause: EntityDamageCause.magic,
      damagingEntity: player,
    });
  } catch {
    return false;
  }

  if (talismanBonus.critHealRatio > 0) {
    try {
      const hpComp = player.getComponent("minecraft:health");
      if (hpComp) {
        const heal = hpComp.effectiveMax * talismanBonus.critHealRatio;
        hpComp.setCurrentValue(Math.min(hpComp.effectiveMax, hpComp.currentValue + heal));
        player.dimension.spawnParticle("elden:grace_aura", {
          x: player.location.x,
          y: player.location.y + 1.0,
          z: player.location.z,
        });
        player.playSound("random.orb", { pitch: 1.55, volume: 0.75 });
      }
    } catch {
      // 無視
    }
  }

  const effectLoc = {
    x: target.location.x,
    y: target.location.y + 1.1,
    z: target.location.z,
  };
  try {
    target.dimension.spawnParticle("elden:critical_strike", effectLoc);
    target.dimension.spawnParticle("elden:blood_slash", effectLoc);
    target.dimension.playSound("random.explode", effectLoc, { pitch: 0.65, volume: 1.0 });
    player.playSound("random.anvil_land", { pitch: 0.8, volume: 0.85 });
  } catch {
    // 無視
  }

  try {
    const pView = player.getViewDirection();
    const hLen = Math.hypot(pView.x, pView.z) || 1;
    target.applyKnockback({ x: (pView.x / hLen) * 0.65, z: (pView.z / hLen) * 0.65 }, 0.25);
  } catch {
    // 無視
  }

  try {
    player.addEffect("resistance", PLAYER_CRIT_INVULN_TICKS, {
      amplifier: 4,
      showParticles: false,
    });
    player.addEffect("regeneration", PLAYER_CRIT_INVULN_TICKS, {
      amplifier: 1,
      showParticles: false,
    });
  } catch {
    // 無視
  }

  const bannerText = `§6§l致命の一撃！ (${dmg})`;
  recentCritBannerMap.set(player.id, {
    text: bannerText,
    untilTick: now + 20,
  });
  try {
    player.onScreenDisplay.setActionBar(bannerText);
  } catch {
    // 無視
  }

  return true;
}

export function getRecentCriticalBanner(player: Player): string | null {
  const rec = recentCritBannerMap.get(player.id);
  if (!rec) return null;
  if (rec.untilTick <= system.currentTick) {
    recentCritBannerMap.delete(player.id);
    return null;
  }
  return rec.text;
}

export function hasStanceBrokenTargetInSight(player: Player, maxDistance = 4.0): boolean {
  if (!player || !player.isValid) return false;
  try {
    const eye = player.getHeadLocation();
    const view = player.getViewDirection();
    const vLen = Math.hypot(view.x, view.y, view.z) || 1;
    const vx = view.x / vLen;
    const vy = view.y / vLen;
    const vz = view.z / vLen;

    const nearby = player.dimension.getEntities({
      location: eye,
      maxDistance: maxDistance + 0.5,
    });
    for (const entity of nearby) {
      if (!isStanceBroken(entity)) continue;
      const cx = entity.location.x - eye.x;
      const cy = entity.location.y + 1.0 - eye.y;
      const cz = entity.location.z - eye.z;
      const dist = Math.hypot(cx, cy, cz);
      if (dist > maxDistance) continue;
      if (dist <= 1.2) return true;
      const dot = (cx / dist) * vx + (cy / dist) * vy + (cz / dist) * vz;
      if (dot >= 0.65) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function tickStanceBreakEffects(): void {
  const now = system.currentTick;
  for (const [entityId, rec] of poiseMap.entries()) {
    let entity: Entity | undefined;
    try {
      entity = world.getEntity(entityId);
    } catch {
      poiseMap.delete(entityId);
      continue;
    }

    if (!entity || !entity.isValid) {
      poiseMap.delete(entityId);
      continue;
    }

    if (rec.stanceBrokenUntilTick > now) {
      try {
        entity.dimension.spawnParticle("elden:stance_break_ring", {
          x: entity.location.x,
          y: entity.location.y + 1.0,
          z: entity.location.z,
        });
      } catch {
        // 無視
      }
      continue;
    }

    if (rec.stanceBrokenUntilTick > 0) {
      rec.stanceBrokenUntilTick = 0;
      rec.poise = 0;
    }

    if (now - rec.lastPoiseHitTick > POISE_RECOVERY_DELAY_TICKS) {
      rec.poise = Math.max(0, rec.poise - POISE_RECOVERY_PER_TICK_CALL);
      if (rec.poise <= 0 && rec.critCooldownUntilTick <= now) {
        poiseMap.delete(entityId);
      }
    }
  }
}
