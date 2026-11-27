import { Entity, EntityDamageCause, Player, system, world } from "@minecraft/server";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { StatusEffectType } from "../../definitions/weapons.ts";
import { getStatusBonusMultiplier } from "./stats.ts";
import { getPlayerStats } from "./storage.ts";
import { notifyTalismanBleedProc } from "./talismans.ts";

interface EntityStatusRecord {
  bleed: number;
  bleedProcs: number;
  frostbite: number;
  frostProcs: number;
  frostActiveUntilTick: number;
  scarletRot: number;
  rotProcs: number;
  rotActiveUntilTick: number;
  destinedDeathUntilTick: number;
  lastTouchTick: number;
}

const statusMap = new Map<string, EntityStatusRecord>();

function getOrCreateRecord(entityId: string): EntityStatusRecord {
  let rec = statusMap.get(entityId);
  if (!rec) {
    rec = {
      bleed: 0,
      bleedProcs: 0,
      frostbite: 0,
      frostProcs: 0,
      frostActiveUntilTick: 0,
      scarletRot: 0,
      rotProcs: 0,
      rotActiveUntilTick: 0,
      destinedDeathUntilTick: 0,
      lastTouchTick: system.currentTick,
    };
    statusMap.set(entityId, rec);
  }
  return rec;
}

function getResistance(entity: Entity, type: StatusEffectType, procs: number): number {
  const mobDef = ELDEN_MOBS[entity.typeId];
  const base = mobDef ? mobDef.statusResistance[type] : 100;
  const isBoss = mobDef?.isBoss ?? false;
  // ボスは発動ごとに耐性が段階上昇
  return isBoss ? base + procs * 55 : base + procs * 20;
}

export function getDamageTakenMultiplier(entity: Entity): number {
  const rec = statusMap.get(entity.id);
  if (!rec) return 1.0;
  return rec.frostActiveUntilTick > system.currentTick ? 1.2 : 1.0;
}

export function applyStatusBuildup(
  target: Entity,
  type: StatusEffectType,
  rawAmount: number,
  attacker?: Entity
): void {
  if (!target.isValid) return;
  if (target.typeId === "elden:lost_runes") return;

  let amount = rawAmount;
  if (attacker instanceof Player) {
    const stats = getPlayerStats(attacker);
    amount *= getStatusBonusMultiplier(stats);
  }

  const rec = getOrCreateRecord(target.id);
  const now = system.currentTick;
  rec.lastTouchTick = now;

  if (type === "bleed") {
    rec.bleed += amount;
    const threshold = getResistance(target, "bleed", rec.bleedProcs);
    if (rec.bleed >= threshold) {
      rec.bleed = 0;
      rec.bleedProcs += 1;
      triggerBleed(target, attacker);
    }
  } else if (type === "frostbite") {
    if (rec.frostActiveUntilTick > now) return;
    rec.frostbite += amount;
    const threshold = getResistance(target, "frostbite", rec.frostProcs);
    if (rec.frostbite >= threshold) {
      rec.frostbite = 0;
      rec.frostProcs += 1;
      rec.frostActiveUntilTick = now + 20 * 15;
      triggerFrostbite(target, attacker);
    }
  } else if (type === "scarlet_rot") {
    if (rec.rotActiveUntilTick > now) return;
    rec.scarletRot += amount;
    const threshold = getResistance(target, "scarlet_rot", rec.rotProcs);
    if (rec.scarletRot >= threshold) {
      rec.scarletRot = 0;
      rec.rotProcs += 1;
      rec.rotActiveUntilTick = now + 20 * 15;
      triggerScarletRot(target);
    }
  }
}

export function applyDestinedDeathDebuff(player: Player): void {
  const rec = getOrCreateRecord(player.id);
  rec.destinedDeathUntilTick = system.currentTick + 20 * 6;
  rec.lastTouchTick = system.currentTick;
  try {
    player.addEffect("wither", 20 * 6, { amplifier: 0, showParticles: true });
    player.addEffect("weakness", 20 * 6, { amplifier: 0, showParticles: false });
    player.onScreenDisplay.setActionBar("§4§l死のルーンに侵食された！ HPが削られていく…");
  } catch {
    // 無視
  }
}

function getEntityMaxHealth(entity: Entity): number {
  try {
    const hpComp = entity.getComponent("minecraft:health");
    return hpComp ? hpComp.effectiveMax : 20;
  } catch {
    return 20;
  }
}

function triggerBleed(target: Entity, attacker?: Entity): void {
  const maxHp = getEntityMaxHealth(target);
  const isBoss = ELDEN_MOBS[target.typeId]?.isBoss ?? false;
  const dmg = isBoss ? Math.round(maxHp * 0.1 + 14) : Math.round(maxHp * 0.22 + 6);
  try {
    target.applyDamage(dmg, {
      cause: EntityDamageCause.magic,
      damagingEntity: attacker,
    });
    const loc = { x: target.location.x, y: target.location.y + 1.0, z: target.location.z };
    target.dimension.spawnParticle("elden:blood_slash", loc);
    target.dimension.playSound("random.hurt", loc, { pitch: 0.7, volume: 1.2 });
    if (attacker instanceof Player) {
      attacker.sendMessage(`§c§l[出血発動] §r§c${dmg} ダメージ！`);
      notifyTalismanBleedProc(attacker);
    }
  } catch {
    // 無視
  }
}

function triggerFrostbite(target: Entity, attacker?: Entity): void {
  const maxHp = getEntityMaxHealth(target);
  const isBoss = ELDEN_MOBS[target.typeId]?.isBoss ?? false;
  const dmg = isBoss ? Math.round(maxHp * 0.08 + 10) : Math.round(maxHp * 0.16 + 5);
  try {
    target.applyDamage(dmg, {
      cause: EntityDamageCause.magic,
      damagingEntity: attacker,
    });
    target.addEffect("slowness", 20 * 15, { amplifier: 1, showParticles: false });
    const loc = { x: target.location.x, y: target.location.y + 1.0, z: target.location.z };
    target.dimension.spawnParticle("elden:frost_burst", loc);
    target.dimension.playSound("random.glass", loc, { pitch: 1.4, volume: 1.1 });
    if (attacker instanceof Player) {
      attacker.sendMessage(`§b§l[凍傷発動] §r§b${dmg} ダメージ ＆ 被ダメージ+20%！`);
    }
  } catch {
    // 無視
  }
}

function triggerScarletRot(target: Entity): void {
  try {
    const loc = { x: target.location.x, y: target.location.y + 1.0, z: target.location.z };
    target.dimension.spawnParticle("elden:rot_spore", loc);
    target.dimension.playSound("mob.witch.ambient", loc, { pitch: 0.8, volume: 1.0 });
    if (target instanceof Player) {
      target.sendMessage("§4§l[朱い腐敗] §r§c腐敗に侵された！");
    }
  } catch {
    // 無視
  }
}

export function getPlayerStatusSummary(player: Player): string {
  const rec = statusMap.get(player.id);
  const now = system.currentTick;
  if (!rec) return "";
  const tags: string[] = [];
  if (rec.rotActiveUntilTick > now) tags.push("§4腐敗");
  if (rec.frostActiveUntilTick > now) tags.push("§b凍傷");
  if (rec.destinedDeathUntilTick > now) tags.push("§c死のルーン");
  if (rec.bleed > 15) tags.push(`§c出血${Math.min(99, Math.round(rec.bleed))}%`);
  return tags.join(" ");
}

export function tickStatusEffects(): void {
  const now = system.currentTick;
  for (const [entityId, rec] of statusMap.entries()) {
    const entity = world.getEntity(entityId);
    if (!entity || !entity.isValid) {
      statusMap.delete(entityId);
      continue;
    }

    // 非攻撃時の自然減衰（10 tick 毎呼び出し想定）
    if (now - rec.lastTouchTick > 60) {
      rec.bleed = Math.max(0, rec.bleed - 4);
      rec.frostbite = Math.max(0, rec.frostbite - 4);
      rec.scarletRot = Math.max(0, rec.scarletRot - 3);
    }

    // 朱い腐敗スリップ（毎秒 ≒ 20 tick 毎）
    if (rec.rotActiveUntilTick > now && now % 20 === 0) {
      try {
        const isBoss = ELDEN_MOBS[entity.typeId]?.isBoss ?? false;
        const rotDmg = isBoss ? 4 : 3;
        entity.applyDamage(rotDmg, { cause: EntityDamageCause.magic });
        entity.dimension.spawnParticle("elden:rot_spore", {
          x: entity.location.x,
          y: entity.location.y + 1.0,
          z: entity.location.z,
        });
      } catch {
        // 無視
      }
    }
  }
}
