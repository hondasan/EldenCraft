import {
  Dimension,
  Entity,
  EntityDamageCause,
  ItemStack,
  Player,
  system,
  Vector3,
  world,
} from "@minecraft/server";
import { WEAPONS, WeaponDefinition } from "../../definitions/weapons.ts";
import { calculateSkillDamage, calculateWeaponBonusDamage } from "../core/stats.ts";
import { applyStatusBuildup, getDamageTakenMultiplier } from "../core/statusEffects.ts";
import { getPlayerStats } from "../core/storage.ts";

const TICKS_PER_SEC = 20;
const ALT_STAFF_COOLDOWN_KEY = "elden:glintstone_staff:alt";

const weaponCooldownUntil = new Map<string, number>();

interface CometAzurBeamState {
  playerId: string;
  endTick: number;
}

interface RotFogZoneState {
  ownerId: string;
  dimensionId: string;
  center: Vector3;
  endTick: number;
  lastDamageTick: number;
}

interface GlintstoneBoltState {
  ownerId: string;
  dimensionId: string;
  pos: Vector3;
  dir: Vector3;
  remainingSteps: number;
  damage: number;
}

interface GreataxeLeapState {
  playerId: string;
  startTick: number;
  damage: number;
}

const activeCometBeams: CometAzurBeamState[] = [];
const activeRotZones: RotFogZoneState[] = [];
const activeGlintstoneBolts: GlintstoneBoltState[] = [];
const activeGreataxeLeaps: GreataxeLeapState[] = [];

function getCooldownKey(playerId: string, weaponId: string): string {
  return `${playerId}:${weaponId}`;
}

function setCooldown(player: Player, weaponId: string, cooldownSec: number): void {
  const ticks = Math.max(1, Math.round(cooldownSec * TICKS_PER_SEC));
  weaponCooldownUntil.set(getCooldownKey(player.id, weaponId), system.currentTick + ticks);
}

export function getWeaponCooldownRemainingSec(player: Player, weaponId: string): number {
  const until = weaponCooldownUntil.get(getCooldownKey(player.id, weaponId)) ?? 0;
  const remaining = until - system.currentTick;
  return remaining > 0 ? Math.ceil((remaining / TICKS_PER_SEC) * 10) / 10 : 0;
}

function isValidCombatTarget(entity: Entity, attacker?: Entity): boolean {
  if (!entity.isValid) return false;
  if (attacker && entity.id === attacker.id) return false;
  // プレイヤーへのフレンドリーファイア禁止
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

function normalize3(v: Vector3): Vector3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function normalizeXZ(v: Vector3): { x: number; z: number } {
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}

function distancePointToSegment(point: Vector3, start: Vector3, end: Vector3): number {
  const abx = end.x - start.x;
  const aby = end.y - start.y;
  const abz = end.z - start.z;
  const apx = point.x - start.x;
  const apy = point.y - start.y;
  const apz = point.z - start.z;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  if (abLenSq <= 1e-6) {
    return Math.hypot(apx, apy, apz);
  }
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq));
  const cx = start.x + abx * t;
  const cy = start.y + aby * t;
  const cz = start.z + abz * t;
  return Math.hypot(point.x - cx, point.y - cy, point.z - cz);
}

function getEntityCenter(entity: Entity): Vector3 {
  return {
    x: entity.location.x,
    y: entity.location.y + 0.9,
    z: entity.location.z,
  };
}

function applySkillHit(
  attacker: Player,
  target: Entity,
  baseDamage: number,
  cause: EntityDamageCause,
  status?: WeaponDefinition["skillStatus"]
): boolean {
  if (!isValidCombatTarget(target, attacker)) return false;
  const dmg = Math.max(1, Math.round(baseDamage * getDamageTakenMultiplier(target)));
  try {
    target.applyDamage(dmg, {
      cause,
      damagingEntity: attacker,
    });
    if (status) {
      applyStatusBuildup(target, status.type, status.amount, attacker);
    }
    return true;
  } catch {
    return false;
  }
}

function safeKnockback(entity: Entity, x: number, z: number, vertical: number): void {
  try {
    entity.applyKnockback({ x, z }, vertical);
  } catch {
    // 無視
  }
}

function spawnParticleLine(
  dimension: Dimension,
  particleId: string,
  start: Vector3,
  dir: Vector3,
  length: number,
  stepMeters: number
): void {
  const steps = Math.max(1, Math.floor(length / stepMeters));
  for (let i = 1; i <= steps; i++) {
    const dist = i * stepMeters;
    try {
      dimension.spawnParticle(particleId, {
        x: start.x + dir.x * dist,
        y: start.y + dir.y * dist,
        z: start.z + dir.z * dist,
      });
    } catch {
      break;
    }
  }
}

function getPlayerHeldWeaponItem(player: Player): ItemStack | undefined {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    return inv?.getItem(player.selectedSlotIndex);
  } catch {
    return undefined;
  }
}

export function handleWeaponHitEntity(attacker: Entity, target: Entity, itemStack?: ItemStack): void {
  if (!(attacker instanceof Player) || !attacker.isValid) return;
  if (!isValidCombatTarget(target, attacker)) return;

  const held = itemStack ?? getPlayerHeldWeaponItem(attacker);
  if (!held) return;

  const weapon = WEAPONS[held.typeId];
  if (!weapon) return;

  const stats = getPlayerStats(attacker);
  const bonusDamage = calculateWeaponBonusDamage(stats, weapon);
  const takenMult = getDamageTakenMultiplier(target);
  // バニラ近接分の baseDamage に加え、能力補正＋凍傷1.2倍倍率の差分を追加ダメージとして適用
  const extraDamage = (weapon.baseDamage + bonusDamage) * takenMult - weapon.baseDamage;

  if (extraDamage >= 0.5) {
    try {
      target.applyDamage(Math.round(extraDamage * 10) / 10, {
        cause: EntityDamageCause.magic,
        damagingEntity: attacker,
      });
    } catch {
      // 無視
    }
  }

  if (weapon.hitStatus) {
    applyStatusBuildup(target, weapon.hitStatus.type, weapon.hitStatus.amount, attacker);
  }
}

function castMoonveil(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const origin = player.getHeadLocation();
  const start: Vector3 = { x: origin.x, y: origin.y - 0.25, z: origin.z };
  const dir = normalize3(player.getViewDirection());
  const range = 14;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };

  spawnParticleLine(player.dimension, "elden:moonveil_slash", start, dir, range, 1.3);
  try {
    player.playSound("item.trident.throw", { pitch: 1.35, volume: 1.0 });
    player.playSound("random.orb", { pitch: 1.6, volume: 0.7 });
  } catch {
    // 無視
  }

  const candidates = player.dimension.getEntities({
    location: start,
    maxDistance: range + 1.5,
  });
  const horiz = normalizeXZ(dir);

  for (const target of candidates) {
    if (!isValidCombatTarget(target, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(target), start, end);
    if (dist <= 1.85) {
      if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, weapon.skillStatus)) {
        safeKnockback(target, horiz.x * 0.65, horiz.z * 0.65, 0.25);
      }
    }
  }
}

function castRiversOfBlood(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const slashDelays = [0, 6, 12];
  for (let idx = 0; idx < slashDelays.length; idx++) {
    const delay = slashDelays[idx];
    system.runTimeout(() => {
      if (!player.isValid) return;

      const head = player.getHeadLocation();
      const start: Vector3 = { x: head.x, y: head.y - 0.3, z: head.z };
      const dir = normalize3(player.getViewDirection());
      const range = 7.0;
      const end: Vector3 = {
        x: start.x + dir.x * range,
        y: start.y + dir.y * range,
        z: start.z + dir.z * range,
      };
      const horiz = normalizeXZ(dir);

      spawnParticleLine(player.dimension, "elden:blood_slash", start, dir, range, 1.2);
      try {
        player.playSound("item.trident.riptide_2", { pitch: 1.2 + idx * 0.12, volume: 0.9 });
      } catch {
        // 無視
      }

      const candidates = player.dimension.getEntities({
        location: start,
        maxDistance: range + 1.5,
      });

      for (const target of candidates) {
        if (!isValidCombatTarget(target, player)) continue;
        const dist = distancePointToSegment(getEntityCenter(target), start, end);
        if (dist <= 2.2) {
          if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, weapon.skillStatus)) {
            safeKnockback(target, horiz.x * 0.45, horiz.z * 0.45, 0.16);
          }
        }
      }
    }, delay);
  }
}

function castDarkMoonGreatsword(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const head = player.getHeadLocation();
  const start: Vector3 = { x: head.x, y: head.y - 0.25, z: head.z };
  const dir = normalize3(player.getViewDirection());
  const range = 15;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };
  const horiz = normalizeXZ(dir);

  spawnParticleLine(player.dimension, "elden:frost_burst", start, dir, range, 1.4);
  try {
    player.playSound("random.glass", { pitch: 0.85, volume: 1.0 });
    player.playSound("item.trident.throw", { pitch: 0.9, volume: 0.9 });
  } catch {
    // 無視
  }

  const candidates = player.dimension.getEntities({
    location: start,
    maxDistance: range + 1.5,
  });

  for (const target of candidates) {
    if (!isValidCombatTarget(target, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(target), start, end);
    if (dist <= 2.1) {
      if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, weapon.skillStatus)) {
        safeKnockback(target, horiz.x * 0.75, horiz.z * 0.75, 0.3);
      }
    }
  }
}

function castStarscourgeGreatsword(player: Player, skillDamage: number): void {
  const origin: Vector3 = { ...player.location };
  const dim = player.dimension;

  // 第1段: 半径10m引き寄せ
  try {
    dim.spawnParticle("elden:gravity_wave", { x: origin.x, y: origin.y + 1.0, z: origin.z });
    player.playSound("mob.endermen.portal", { pitch: 0.65, volume: 1.1 });
  } catch {
    // 無視
  }

  const pullTargets = dim.getEntities({
    location: origin,
    maxDistance: 10,
  });
  const pullDamage = Math.max(3, Math.round(skillDamage * 0.35));

  for (const target of pullTargets) {
    if (!isValidCombatTarget(target, player)) continue;
    const dx = origin.x - target.location.x;
    const dz = origin.z - target.location.z;
    const dist = Math.hypot(dx, dz) || 1;
    const strength = Math.min(2.2, 0.7 + dist * 0.16);
    applySkillHit(player, target, pullDamage, EntityDamageCause.magic);
    safeKnockback(target, (dx / dist) * strength, (dz / dist) * strength, 0.35);
  }

  // 第2段: 0.5秒(10 tick)後に重力爆発＆打ち上げ（地形破壊なし）
  system.runTimeout(() => {
    if (!player.isValid) return;
    const center: Vector3 = { ...player.location };
    const burstDim = player.dimension;

    try {
      burstDim.spawnParticle("elden:gravity_wave", { x: center.x, y: center.y + 0.8, z: center.z });
      burstDim.spawnParticle("elden:gravity_wave", { x: center.x, y: center.y + 1.5, z: center.z });
      player.playSound("random.explode", { pitch: 0.7, volume: 1.0 });
    } catch {
      // 無視
    }

    const burstTargets = burstDim.getEntities({
      location: center,
      maxDistance: 7.5,
    });
    for (const target of burstTargets) {
      if (!isValidCombatTarget(target, player)) continue;
      const dx = target.location.x - center.x;
      const dz = target.location.z - center.z;
      const dist = Math.hypot(dx, dz) || 1;
      applySkillHit(player, target, skillDamage, EntityDamageCause.magic);
      safeKnockback(target, (dx / dist) * 0.9, (dz / dist) * 0.9, 0.85);
    }
  }, 10);
}

function castHandOfMalenia(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const stageDelays = [0, 8, 16];

  for (let idx = 0; idx < stageDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const view = player.getViewDirection();
      const horiz = normalizeXZ(view);
      safeKnockback(player, horiz.x * 1.45, horiz.z * 1.45, 0.18);

      const center: Vector3 = { x: player.location.x, y: player.location.y + 1.0, z: player.location.z };
      try {
        player.dimension.spawnParticle("elden:dodge_trail", center);
        player.dimension.spawnParticle("elden:blood_slash", {
          x: center.x + horiz.x * 1.5,
          y: center.y,
          z: center.z + horiz.z * 1.5,
        });
        player.playSound("item.trident.riptide_3", { pitch: 1.25 + idx * 0.1, volume: 0.95 });
      } catch {
        // 無視
      }

      const targets = player.dimension.getEntities({
        location: player.location,
        maxDistance: 4.5,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, weapon.skillStatus)) {
          safeKnockback(target, horiz.x * 0.35, horiz.z * 0.35, 0.12);
        }
      }
    }, stageDelays[idx]);
  }
}

function castGlintstoneStaff(player: Player, weapon: WeaponDefinition, skillDamage: number): boolean {
  if (player.isSneaking) {
    // 彗星アズール: 3秒間(60 tick) 18m貫通極太ビーム
    const altRemaining = getWeaponCooldownRemainingSec(player, ALT_STAFF_COOLDOWN_KEY);
    if (altRemaining > 0) {
      player.sendMessage(`§b[彗星アズール] §7クールダウン中（残り ${altRemaining.toFixed(1)}秒）`);
      return false;
    }

    setCooldown(player, ALT_STAFF_COOLDOWN_KEY, weapon.altSkillCooldownSec ?? 10.0);
    // 既存ビームがあれば上書き延長
    const existing = activeCometBeams.find((b) => b.playerId === player.id);
    if (existing) {
      existing.endTick = system.currentTick + 60;
    } else {
      activeCometBeams.push({
        playerId: player.id,
        endTick: system.currentTick + 60,
      });
    }

    try {
      player.playSound("mob.warden.sonic_boom", { pitch: 1.35, volume: 0.9 });
      player.sendMessage("§b§l[彗星アズール] §r§b魔力の奔流を放った！");
    } catch {
      // 無視
    }
    return true;
  }

  // 輝石の礫: 20m追尾補正弾
  const head = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const startPos: Vector3 = {
    x: head.x + dir.x * 1.1,
    y: head.y - 0.15 + dir.y * 1.1,
    z: head.z + dir.z * 1.1,
  };

  activeGlintstoneBolts.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    pos: startPos,
    dir,
    remainingSteps: 6, // 4tickごとに 3.3m 進行 ≒ 約20m
    damage: skillDamage,
  });

  try {
    player.dimension.spawnParticle("elden:glintstone_beam", startPos);
    player.playSound("random.orb", { pitch: 1.5, volume: 0.85 });
  } catch {
    // 無視
  }
  return true;
}

function castAntspurRapier(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const head = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const horiz = normalizeXZ(dir);

  safeKnockback(player, horiz.x * 1.5, horiz.z * 1.5, 0.14);

  const start: Vector3 = { x: head.x, y: head.y - 0.35, z: head.z };
  const range = 5.5;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };

  spawnParticleLine(player.dimension, "elden:rot_spore", start, dir, range, 1.3);
  try {
    player.playSound("item.trident.throw", { pitch: 1.2, volume: 0.9 });
    player.playSound("mob.witch.ambient", { pitch: 0.9, volume: 0.7 });
  } catch {
    // 無視
  }

  const candidates = player.dimension.getEntities({
    location: start,
    maxDistance: range + 1.5,
  });

  for (const target of candidates) {
    if (!isValidCombatTarget(target, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(target), start, end);
    if (dist <= 1.7) {
      applySkillHit(player, target, skillDamage, EntityDamageCause.magic, weapon.skillStatus);
    }
  }

  // 4秒間持続する腐敗霧エリアを登録
  const fogCenter: Vector3 = {
    x: player.location.x + horiz.x * 3.0,
    y: player.location.y + 0.5,
    z: player.location.z + horiz.z * 3.0,
  };
  activeRotZones.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    center: fogCenter,
    endTick: system.currentTick + 80,
    lastDamageTick: system.currentTick,
  });
}

function castExecutionersGreataxe(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  safeKnockback(player, horiz.x * 1.25, horiz.z * 1.25, 0.58);

  try {
    player.playSound("item.trident.riptide_1", { pitch: 0.85, volume: 1.0 });
  } catch {
    // 無視
  }

  activeGreataxeLeaps.push({
    playerId: player.id,
    startTick: system.currentTick,
    damage: skillDamage,
  });
}

export function handleWeaponUse(player: Player, itemStack: ItemStack): void {
  if (!player || !player.isValid || !itemStack) return;

  const weapon = WEAPONS[itemStack.typeId];
  if (!weapon) return;

  // 輝石の杖のみスニーク時別CD管理
  if (weapon.id === "elden:glintstone_staff" && player.isSneaking) {
    const stats = getPlayerStats(player);
    const skillDamage = calculateSkillDamage(stats, weapon);
    castGlintstoneStaff(player, weapon, skillDamage);
    return;
  }

  const remaining = getWeaponCooldownRemainingSec(player, weapon.id);
  if (remaining > 0) {
    player.sendMessage(`§e[${weapon.skillNameJa}] §7クールダウン中（残り ${remaining.toFixed(1)}秒）`);
    return;
  }

  const stats = getPlayerStats(player);
  const skillDamage = calculateSkillDamage(stats, weapon);

  setCooldown(player, weapon.id, weapon.skillCooldownSec);

  switch (weapon.id) {
    case "elden:moonveil":
      castMoonveil(player, weapon, skillDamage);
      break;
    case "elden:rivers_of_blood":
      castRiversOfBlood(player, weapon, skillDamage);
      break;
    case "elden:dark_moon_greatsword":
      castDarkMoonGreatsword(player, weapon, skillDamage);
      break;
    case "elden:starscourge_greatsword":
      castStarscourgeGreatsword(player, skillDamage);
      break;
    case "elden:hand_of_malenia":
      castHandOfMalenia(player, weapon, skillDamage);
      break;
    case "elden:glintstone_staff":
      castGlintstoneStaff(player, weapon, skillDamage);
      break;
    case "elden:antspur_rapier":
      castAntspurRapier(player, weapon, skillDamage);
      break;
    case "elden:executioners_greataxe":
      castExecutionersGreataxe(player, skillDamage);
      break;
  }
}

function tickCometAzurBeams(now: number): void {
  for (let i = activeCometBeams.length - 1; i >= 0; i--) {
    const beam = activeCometBeams[i];
    if (now > beam.endTick) {
      activeCometBeams.splice(i, 1);
      continue;
    }

    const player = world.getAllPlayers().find((p) => p.id === beam.playerId);
    if (!player || !player.isValid) {
      activeCometBeams.splice(i, 1);
      continue;
    }

    const weapon = WEAPONS["elden:glintstone_staff"];
    const stats = getPlayerStats(player);
    const pulseDamage = Math.max(3, Math.round(calculateSkillDamage(stats, weapon) * 0.45));

    const head = player.getHeadLocation();
    const start: Vector3 = { x: head.x, y: head.y - 0.15, z: head.z };
    const dir = normalize3(player.getViewDirection());
    const range = 18;
    const end: Vector3 = {
      x: start.x + dir.x * range,
      y: start.y + dir.y * range,
      z: start.z + dir.z * range,
    };

    spawnParticleLine(player.dimension, "elden:glintstone_beam", start, dir, range, 1.5);
    if (now % 8 === 0) {
      try {
        player.playSound("beacon.ambient", { pitch: 1.6, volume: 0.7 });
      } catch {
        // 無視
      }
    }

    const candidates = player.dimension.getEntities({
      location: start,
      maxDistance: range + 1.5,
    });
    for (const target of candidates) {
      if (!isValidCombatTarget(target, player)) continue;
      const dist = distancePointToSegment(getEntityCenter(target), start, end);
      if (dist <= 2.1) {
        applySkillHit(player, target, pulseDamage, EntityDamageCause.magic);
      }
    }
  }
}

function tickGlintstoneBolts(): void {
  for (let i = activeGlintstoneBolts.length - 1; i >= 0; i--) {
    const bolt = activeGlintstoneBolts[i];
    if (bolt.remainingSteps <= 0) {
      activeGlintstoneBolts.splice(i, 1);
      continue;
    }

    const owner = world.getAllPlayers().find((p) => p.id === bolt.ownerId);
    if (!owner || !owner.isValid) {
      activeGlintstoneBolts.splice(i, 1);
      continue;
    }

    let dim: Dimension;
    try {
      dim = world.getDimension(bolt.dimensionId);
    } catch {
      activeGlintstoneBolts.splice(i, 1);
      continue;
    }

    // 進行方向付近の敵へゆるやかに追尾補正
    try {
      const seekRadius = 5.0;
      const nearby = dim.getEntities({
        location: bolt.pos,
        maxDistance: seekRadius,
      });
      let bestTarget: Entity | undefined;
      let bestDist = Infinity;
      for (const candidate of nearby) {
        if (!isValidCombatTarget(candidate, owner)) continue;
        const center = getEntityCenter(candidate);
        const d = Math.hypot(center.x - bolt.pos.x, center.y - bolt.pos.y, center.z - bolt.pos.z);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = candidate;
        }
      }

      if (bestTarget) {
        const targetCenter = getEntityCenter(bestTarget);
        const toTarget = normalize3({
          x: targetCenter.x - bolt.pos.x,
          y: targetCenter.y - bolt.pos.y,
          z: targetCenter.z - bolt.pos.z,
        });
        bolt.dir = normalize3({
          x: bolt.dir.x * 0.55 + toTarget.x * 0.45,
          y: bolt.dir.y * 0.55 + toTarget.y * 0.45,
          z: bolt.dir.z * 0.55 + toTarget.z * 0.45,
        });
      }
    } catch {
      // 無視
    }

    const stepLength = 3.3;
    const nextPos: Vector3 = {
      x: bolt.pos.x + bolt.dir.x * stepLength,
      y: bolt.pos.y + bolt.dir.y * stepLength,
      z: bolt.pos.z + bolt.dir.z * stepLength,
    };

    try {
      dim.spawnParticle("elden:glintstone_beam", nextPos);
      const hitCandidates = dim.getEntities({
        location: nextPos,
        maxDistance: 2.6,
      });

      let hitTarget: Entity | undefined;
      for (const candidate of hitCandidates) {
        if (!isValidCombatTarget(candidate, owner)) continue;
        const dist = distancePointToSegment(getEntityCenter(candidate), bolt.pos, nextPos);
        if (dist <= 1.8) {
          hitTarget = candidate;
          break;
        }
      }

      if (hitTarget) {
        applySkillHit(owner, hitTarget, bolt.damage, EntityDamageCause.magic);
        const horiz = normalizeXZ(bolt.dir);
        safeKnockback(hitTarget, horiz.x * 0.35, horiz.z * 0.35, 0.14);
        dim.spawnParticle("elden:glintstone_beam", getEntityCenter(hitTarget));
        owner.playSound("random.orb", { pitch: 0.9, volume: 0.75 });
        activeGlintstoneBolts.splice(i, 1);
        continue;
      }
    } catch {
      activeGlintstoneBolts.splice(i, 1);
      continue;
    }

    bolt.pos = nextPos;
    bolt.remainingSteps -= 1;
  }
}

function tickRotFogZones(now: number): void {
  for (let i = activeRotZones.length - 1; i >= 0; i--) {
    const zone = activeRotZones[i];
    if (now > zone.endTick) {
      activeRotZones.splice(i, 1);
      continue;
    }

    let dim: Dimension;
    try {
      dim = world.getDimension(zone.dimensionId);
    } catch {
      activeRotZones.splice(i, 1);
      continue;
    }

    const owner = world.getAllPlayers().find((p) => p.id === zone.ownerId);

    // 霧パーティクル（過剰発生を避けつつ2点だけ発生）
    try {
      dim.spawnParticle("elden:rot_spore", zone.center);
      if (now % 8 === 0) {
        dim.spawnParticle("elden:rot_spore", {
          x: zone.center.x + (Math.random() - 0.5) * 2.4,
          y: zone.center.y + 0.3,
          z: zone.center.z + (Math.random() - 0.5) * 2.4,
        });
      }
    } catch {
      // 未ロードチャンク等
      continue;
    }

    if (now - zone.lastDamageTick < 12) continue;
    zone.lastDamageTick = now;

    if (!owner || !owner.isValid) continue;

    try {
      const targets = dim.getEntities({
        location: zone.center,
        maxDistance: 3.5,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, owner)) continue;
        applySkillHit(owner, target, 2, EntityDamageCause.magic, {
          type: "scarlet_rot",
          amount: 16,
        });
      }
    } catch {
      // 無視
    }
  }
}

function tickGreataxeLeaps(now: number): void {
  for (let i = activeGreataxeLeaps.length - 1; i >= 0; i--) {
    const leap = activeGreataxeLeaps[i];
    const player = world.getAllPlayers().find((p) => p.id === leap.playerId);
    if (!player || !player.isValid) {
      activeGreataxeLeaps.splice(i, 1);
      continue;
    }

    const elapsed = now - leap.startTick;
    if (elapsed < 4) continue;
    if (!player.isOnGround && elapsed < 16) continue;

    activeGreataxeLeaps.splice(i, 1);

    const center: Vector3 = { ...player.location };
    try {
      player.dimension.spawnParticle("elden:gravity_wave", {
        x: center.x,
        y: center.y + 0.4,
        z: center.z,
      });
      player.dimension.spawnParticle("elden:dodge_trail", {
        x: center.x,
        y: center.y + 0.6,
        z: center.z,
      });
      player.playSound("random.explode", { pitch: 0.75, volume: 0.95 });
    } catch {
      // 無視
    }

    const targets = player.dimension.getEntities({
      location: center,
      maxDistance: 5.0,
    });
    for (const target of targets) {
      if (!isValidCombatTarget(target, player)) continue;
      const dx = target.location.x - center.x;
      const dz = target.location.z - center.z;
      const dist = Math.hypot(dx, dz) || 1;
      applySkillHit(player, target, leap.damage, EntityDamageCause.magic);
      safeKnockback(target, (dx / dist) * 1.4, (dz / dist) * 1.4, 0.65);
    }
  }
}

export function tickWeaponEffects(): void {
  const now = system.currentTick;
  tickCometAzurBeams(now);
  tickGlintstoneBolts();
  tickRotFogZones(now);
  tickGreataxeLeaps(now);
}
