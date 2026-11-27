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
import { WEAPONS, type WeaponDefinition } from "../../definitions/weapons.ts";
import { EquippedArmorBonus, getEquippedArmorBonus } from "../core/armor.ts";
import { applyPoiseDamage, tryExecuteCriticalHit } from "../core/critical.ts";
import {
  calculateSkillDamage,
  calculateWeaponBonusDamage,
  getStatusBonusMultiplier,
} from "../core/stats.ts";
import { applyStatusBuildup, getDamageTakenMultiplier } from "../core/statusEffects.ts";
import { getPlayerStats } from "../core/storage.ts";
import {
  EquippedTalismanBonus,
  getEquippedTalismanBonus,
  notifyTalismanHitCombo,
} from "../core/talismans.ts";
import { getWeaponUpgradeLevel } from "../core/upgrade.ts";

const TICKS_PER_SEC = 20;
const ALT_STAFF_COOLDOWN_KEY = "elden:glintstone_staff:alt";
const ALT_NIGHT_FLAME_COOLDOWN_KEY = "elden:sword_of_night_and_flame:alt";
const ALT_CARIAN_COOLDOWN_KEY = "elden:carian_regal_scepter:alt";

const weaponCooldownUntil = new Map<string, number>();

interface CometAzurBeamState {
  playerId: string;
  endTick: number;
}

interface CarianSpinState {
  playerId: string;
  endTick: number;
  lastHitTick: number;
  pulseDamage: number;
  angleStep: number;
}

interface RotFogZoneState {
  ownerId: string;
  dimensionId: string;
  center: Vector3;
  endTick: number;
  lastDamageTick: number;
  armorBonus: EquippedArmorBonus;
  talismanBonus: EquippedTalismanBonus;
}

interface GlintstoneBoltState {
  ownerId: string;
  dimensionId: string;
  pos: Vector3;
  dir: Vector3;
  remainingSteps: number;
  damage: number;
  isFullMoon?: boolean;
}

type LeapSkillKind =
  | "executioners_greataxe"
  | "giant_crusher"
  | "marikas_hammer"
  | "royal_greatsword"
  | "vykes_war_spear";

interface GreataxeLeapState {
  playerId: string;
  startTick: number;
  damage: number;
  kind: LeapSkillKind;
  horiz: { x: number; z: number };
  weapon?: WeaponDefinition;
  armorBonus?: EquippedArmorBonus;
  talismanBonus?: EquippedTalismanBonus;
}

interface GoldenWaveState {
  ownerId: string;
  dimensionId: string;
  origin: Vector3;
  horizDir: { x: number; z: number };
  step: number;
  maxSteps: number;
  damage: number;
  hitIds: Set<string>;
}

interface DestinedDeathSphereState {
  ownerId: string;
  dimensionId: string;
  center: Vector3;
  endTick: number;
  lastHitTick: number;
  damage: number;
  status?: WeaponDefinition["skillStatus"];
  armorBonus: EquippedArmorBonus;
  talismanBonus: EquippedTalismanBonus;
}

const activeCometBeams: CometAzurBeamState[] = [];
const activeCarianSpins: CarianSpinState[] = [];
const activeRotZones: RotFogZoneState[] = [];
const activeGlintstoneBolts: GlintstoneBoltState[] = [];
const activeGreataxeLeaps: GreataxeLeapState[] = [];
const activeGoldenWaves: GoldenWaveState[] = [];
const activeDestinedSpheres: DestinedDeathSphereState[] = [];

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

function applyWeaponStatusWithArmor(
  attacker: Player,
  target: Entity,
  status: NonNullable<WeaponDefinition["skillStatus"]>,
  armorBonus?: EquippedArmorBonus,
  talismanBonus?: EquippedTalismanBonus
): void {
  const armor = armorBonus ?? getEquippedArmorBonus(attacker);
  const talisman = talismanBonus ?? getEquippedTalismanBonus(attacker);
  const rawStats = getPlayerStats(attacker);
  const baseMult = getStatusBonusMultiplier(rawStats);
  const fullMult = getStatusBonusMultiplier(rawStats, armor, status.type, talisman);
  const ratio = baseMult > 0 ? fullMult / baseMult : 1.0;
  applyStatusBuildup(target, status.type, status.amount * ratio, attacker);
}

function applySkillHit(
  attacker: Player,
  target: Entity,
  baseDamage: number,
  cause: EntityDamageCause,
  status?: WeaponDefinition["skillStatus"],
  armorBonus?: EquippedArmorBonus,
  poiseDamage?: number,
  talismanBonus?: EquippedTalismanBonus
): boolean {
  if (!isValidCombatTarget(target, attacker)) return false;
  const dmg = Math.max(1, Math.round(baseDamage * getDamageTakenMultiplier(target)));
  try {
    target.applyDamage(dmg, {
      cause,
      damagingEntity: attacker,
    });
    if (status) {
      applyWeaponStatusWithArmor(attacker, target, status, armorBonus, talismanBonus);
    }
    if (poiseDamage && poiseDamage > 0) {
      applyPoiseDamage(target, poiseDamage, attacker);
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

function safeSpawnParticle(dimension: Dimension, particleId: string, location: Vector3): void {
  try {
    dimension.spawnParticle(particleId, location);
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

function spawnWideSlashArcLine(
  dimension: Dimension,
  arcParticleId: string,
  trailParticleId: string,
  start: Vector3,
  dir: Vector3,
  range: number,
  stepMeters: number,
  arcSpreadMeters: number
): void {
  const horiz = normalizeXZ(dir);
  const rightX = -horiz.z;
  const rightZ = horiz.x;
  const steps = Math.max(1, Math.floor(range / stepMeters));

  for (let i = 1; i <= steps; i++) {
    const dist = i * stepMeters;
    const cx = start.x + dir.x * dist;
    const cy = start.y + dir.y * dist;
    const cz = start.z + dir.z * dist;

    safeSpawnParticle(dimension, trailParticleId, { x: cx, y: cy, z: cz });
    if (i % 2 === 1) {
      safeSpawnParticle(dimension, arcParticleId, { x: cx, y: cy, z: cz });
      safeSpawnParticle(dimension, arcParticleId, {
        x: cx + rightX * arcSpreadMeters,
        y: cy,
        z: cz + rightZ * arcSpreadMeters,
      });
      safeSpawnParticle(dimension, arcParticleId, {
        x: cx - rightX * arcSpreadMeters,
        y: cy,
        z: cz - rightZ * arcSpreadMeters,
      });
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

  // 体勢崩しまたは背後致命が成立した場合は致命の一撃へ委譲し、通常ヒット追加計算をスキップ
  if (tryExecuteCriticalHit(attacker, target, weapon)) {
    return;
  }

  const stats = getPlayerStats(attacker);
  const armorBonus = getEquippedArmorBonus(attacker);
  const talismanBonus = getEquippedTalismanBonus(attacker);
  const comboMult = notifyTalismanHitCombo(attacker);
  const upgradeLv = getWeaponUpgradeLevel(held);
  void upgradeLv;
  const bonusDamage = calculateWeaponBonusDamage(stats, weapon, armorBonus, held, talismanBonus);
  const takenMult = getDamageTakenMultiplier(target);
  // バニラ近接分の baseDamage に加え、能力補正＋防具補正＋強化倍率＋タリスマン連撃＋凍傷1.2倍倍率の差分を追加ダメージとして適用
  const extraDamage = (weapon.baseDamage + bonusDamage) * comboMult * takenMult - weapon.baseDamage;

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
    applyWeaponStatusWithArmor(attacker, target, weapon.hitStatus, armorBonus, talismanBonus);
  }

  // 落下中のジャンプ攻撃なら体勢削り 1.6 倍ボーナス
  let isJumpAttack = false;
  try {
    const velocity = attacker.getVelocity();
    isJumpAttack = !attacker.isOnGround && velocity.y < -0.1;
  } catch {
    isJumpAttack = false;
  }
  const poiseDmg = Math.round(weapon.poiseDamage * (isJumpAttack ? 1.6 : 1.0));
  applyPoiseDamage(target, poiseDmg, attacker);
}

function castMoonveil(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const origin = player.getHeadLocation();
  const start: Vector3 = { x: origin.x, y: origin.y - 0.25, z: origin.z };
  const dir = normalize3(player.getViewDirection());
  const range = 14;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };

  spawnWideSlashArcLine(
    player.dimension,
    "elden:slash_arc_cyan",
    "elden:moonveil_slash",
    start,
    dir,
    range,
    1.3,
    1.1
  );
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
    if (dist <= 2.1) {
      if (
        applySkillHit(
          player,
          target,
          skillDamage,
          EntityDamageCause.magic,
          weapon.skillStatus,
          armorBonus,
          Math.round(weapon.poiseDamage * 1.3),
          talismanBonus
        )
      ) {
        safeKnockback(target, horiz.x * 0.65, horiz.z * 0.65, 0.25);
      }
    }
  }
}

function castRiversOfBlood(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const slashDelays = [0, 6, 12];
  for (let idx = 0; idx < slashDelays.length; idx++) {
    const delay = slashDelays[idx];
    system.runTimeout(() => {
      if (!player.isValid) return;

      const head = player.getHeadLocation();
      const start: Vector3 = { x: head.x, y: head.y - 0.3, z: head.z };
      const dir = normalize3(player.getViewDirection());
      const range = 7.5;
      const end: Vector3 = {
        x: start.x + dir.x * range,
        y: start.y + dir.y * range,
        z: start.z + dir.z * range,
      };
      const horiz = normalizeXZ(dir);

      spawnWideSlashArcLine(
        player.dimension,
        "elden:slash_arc_crimson",
        "elden:blood_slash",
        start,
        dir,
        range,
        1.2,
        0.95
      );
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
        if (dist <= 2.3) {
          if (
            applySkillHit(
              player,
              target,
              skillDamage,
              EntityDamageCause.magic,
              weapon.skillStatus,
              armorBonus,
              Math.round(weapon.poiseDamage * 0.6),
              talismanBonus
            )
          ) {
            safeKnockback(target, horiz.x * 0.45, horiz.z * 0.45, 0.16);
          }
        }
      }
    }, delay);
  }
}

function castDarkMoonGreatsword(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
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

  spawnWideSlashArcLine(
    player.dimension,
    "elden:slash_arc_frost",
    "elden:frost_burst",
    start,
    dir,
    range,
    1.4,
    1.15
  );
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
    if (dist <= 2.2) {
      if (
        applySkillHit(
          player,
          target,
          skillDamage,
          EntityDamageCause.magic,
          weapon.skillStatus,
          armorBonus,
          Math.round(weapon.poiseDamage * 1.4),
          talismanBonus
        )
      ) {
        safeKnockback(target, horiz.x * 0.75, horiz.z * 0.75, 0.3);
      }
    }
  }
}

function castStarscourgeGreatsword(player: Player, skillDamage: number): void {
  const origin: Vector3 = { ...player.location };
  const dim = player.dimension;

  // 第1段: 半径10m引き寄せ＋重力輪収束
  safeSpawnParticle(dim, "elden:gravity_ring", { x: origin.x, y: origin.y + 0.8, z: origin.z });
  safeSpawnParticle(dim, "elden:gravity_wave", { x: origin.x, y: origin.y + 1.1, z: origin.z });
  try {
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
    safeSpawnParticle(dim, "elden:gravity_ring", getEntityCenter(target));
    applySkillHit(player, target, pullDamage, EntityDamageCause.magic, undefined, undefined, 10);
    safeKnockback(target, (dx / dist) * strength, (dz / dist) * strength, 0.35);
  }

  // 第2段: 0.5秒(10 tick)後に重力爆発＆打ち上げ（地形破壊なし）
  system.runTimeout(() => {
    if (!player.isValid) return;
    const center: Vector3 = { ...player.location };
    const burstDim = player.dimension;

    safeSpawnParticle(burstDim, "elden:gravity_ring", { x: center.x, y: center.y + 0.4, z: center.z });
    safeSpawnParticle(burstDim, "elden:gravity_wave", { x: center.x, y: center.y + 0.9, z: center.z });
    safeSpawnParticle(burstDim, "elden:gravity_wave", { x: center.x, y: center.y + 1.6, z: center.z });
    try {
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
      applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, 28);
      safeKnockback(target, (dx / dist) * 0.9, (dz / dist) * 0.9, 0.85);
    }
  }, 10);
}

function castHandOfMalenia(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const stageDelays = [0, 8, 16];

  for (let idx = 0; idx < stageDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const view = player.getViewDirection();
      const horiz = normalizeXZ(view);
      safeKnockback(player, horiz.x * 1.45, horiz.z * 1.45, 0.18);

      const center: Vector3 = { x: player.location.x, y: player.location.y + 1.0, z: player.location.z };
      const slashPos: Vector3 = {
        x: center.x + horiz.x * 1.6,
        y: center.y,
        z: center.z + horiz.z * 1.6,
      };
      safeSpawnParticle(player.dimension, "elden:dodge_trail", center);
      safeSpawnParticle(player.dimension, "elden:slash_arc_gold", slashPos);
      safeSpawnParticle(player.dimension, "elden:blood_slash", slashPos);
      try {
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
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            Math.round(weapon.poiseDamage * 0.55),
            talismanBonus
          )
        ) {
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

  safeSpawnParticle(player.dimension, "elden:glintstone_beam", startPos);
  try {
    player.playSound("random.orb", { pitch: 1.5, volume: 0.85 });
  } catch {
    // 無視
  }
  return true;
}

function castAntspurRapier(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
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
  safeSpawnParticle(player.dimension, "elden:rot_blossom", {
    x: player.location.x + horiz.x * 3.0,
    y: player.location.y + 0.6,
    z: player.location.z + horiz.z * 3.0,
  });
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
      applySkillHit(
        player,
        target,
        skillDamage,
        EntityDamageCause.magic,
        weapon.skillStatus,
        armorBonus,
        14,
        talismanBonus
      );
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
    armorBonus,
    talismanBonus,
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
    kind: "executioners_greataxe",
    horiz,
  });
}

function castBlasphemousBlade(player: Player, skillDamage: number): void {
  const origin: Vector3 = { x: player.location.x, y: player.location.y + 0.45, z: player.location.z };
  const horiz = normalizeXZ(player.getViewDirection());
  const dim = player.dimension;
  const hitIds = new Set<string>();
  let totalHealed = 0;

  try {
    player.playSound("mob.blaze.shoot", { pitch: 0.75, volume: 1.0 });
    player.playSound("random.explode", { pitch: 0.65, volume: 0.7 });
  } catch {
    // 無視
  }

  // 前方16mを4段階(各4m)で地面を這う直線炎波として前進掃討
  const stepDelays = [0, 2, 4, 6];
  for (let s = 0; s < stepDelays.length; s++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const segStartDist = s * 4;
      const segEndDist = (s + 1) * 4;
      const segStart: Vector3 = {
        x: origin.x + horiz.x * segStartDist,
        y: origin.y,
        z: origin.z + horiz.z * segStartDist,
      };
      const segEnd: Vector3 = {
        x: origin.x + horiz.x * segEndDist,
        y: origin.y,
        z: origin.z + horiz.z * segEndDist,
      };

      for (let d = segStartDist + 0.8; d <= segEndDist; d += 1.05) {
        safeSpawnParticle(dim, "elden:blasphemous_flame", {
          x: origin.x + horiz.x * d,
          y: origin.y,
          z: origin.z + horiz.z * d,
        });
      }

      let candidates: Entity[] = [];
      try {
        candidates = dim.getEntities({
          location: segEnd,
          maxDistance: 4.8,
        });
      } catch {
        return;
      }

      const hpComp = player.getComponent("minecraft:health");
      const maxHp = hpComp ? hpComp.effectiveMax : 20;
      const maxHealPerCast = maxHp * 0.3;
      const perHitHeal = maxHp * 0.12;

      for (const target of candidates) {
        if (hitIds.has(target.id) || !isValidCombatTarget(target, player)) continue;
        const center = getEntityCenter(target);
        const dist = distancePointToSegment(
          { x: center.x, y: origin.y, z: center.z },
          segStart,
          segEnd
        );
        if (dist <= 2.1 && Math.abs(target.location.y - origin.y) <= 2.5) {
          hitIds.add(target.id);
          if (applySkillHit(player, target, skillDamage, EntityDamageCause.fire, undefined, undefined, 24)) {
            safeKnockback(target, horiz.x * 0.65, horiz.z * 0.65, 0.25);
            try {
              target.setOnFire(3, true);
            } catch {
              // 無視
            }
            if (hpComp && totalHealed < maxHealPerCast) {
              const heal = Math.min(perHitHeal, maxHealPerCast - totalHealed);
              totalHealed += heal;
              hpComp.setCurrentValue(Math.min(maxHp, hpComp.currentValue + heal));
              safeSpawnParticle(dim, "elden:blood_slash", {
                x: player.location.x,
                y: player.location.y + 1.0,
                z: player.location.z,
              });
            }
          }
        }
      }
    }, stepDelays[s]);
  }
}

function castSacredRelicSword(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  const origin: Vector3 = {
    x: player.location.x + horiz.x * 1.5,
    y: player.location.y + 0.7,
    z: player.location.z + horiz.z * 1.5,
  };

  try {
    player.playSound("beacon.activate", { pitch: 1.25, volume: 1.0 });
    player.playSound("item.trident.throw", { pitch: 0.8, volume: 0.9 });
  } catch {
    // 無視
  }

  activeGoldenWaves.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    origin,
    horizDir: horiz,
    step: 0,
    maxSteps: 5, // 5段階 × 4m = 前方20m
    damage: skillDamage,
    hitIds: new Set<string>(),
  });
}

function castMalikethsBlackBlade(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const horiz = normalizeXZ(player.getViewDirection());
  safeKnockback(player, horiz.x * 1.35, horiz.z * 1.35, 0.36);

  const sphereCenter: Vector3 = {
    x: player.location.x + horiz.x * 4.5,
    y: player.location.y + 1.0,
    z: player.location.z + horiz.z * 4.5,
  };

  safeSpawnParticle(player.dimension, "elden:slash_arc_destined", sphereCenter);
  safeSpawnParticle(player.dimension, "elden:destined_death", sphereCenter);
  try {
    player.playSound("mob.wither.shoot", { pitch: 0.75, volume: 1.0 });
    player.playSound("item.trident.riptide_3", { pitch: 0.85, volume: 0.9 });
  } catch {
    // 無視
  }

  // 初撃斬り込み
  const initialTargets = player.dimension.getEntities({
    location: sphereCenter,
    maxDistance: 4.0,
  });
  for (const target of initialTargets) {
    if (!isValidCombatTarget(target, player)) continue;
    applySkillHit(
      player,
      target,
      skillDamage,
      EntityDamageCause.magic,
      weapon.skillStatus,
      armorBonus,
      20,
      talismanBonus
    );
  }

  // 2秒間(40 tick)持続する赤黒斬撃球体を登録
  activeDestinedSpheres.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    center: sphereCenter,
    endTick: system.currentTick + 40,
    lastHitTick: system.currentTick,
    damage: Math.max(4, Math.round(skillDamage * 0.65)),
    status: weapon.skillStatus,
    armorBonus,
    talismanBonus,
  });
}

function castMohgwynsSacredSpear(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const pulseDelays = [0, 10, 20]; // 0.5秒間隔で3回
  for (let idx = 0; idx < pulseDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const center: Vector3 = { x: player.location.x, y: player.location.y + 0.8, z: player.location.z };
      const dim = player.dimension;

      safeSpawnParticle(dim, "elden:bloodboon_ring", center);
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI * 2 * k) / 6;
        safeSpawnParticle(dim, "elden:blood_slash", {
          x: center.x + Math.cos(angle) * 4.5,
          y: center.y + 0.3,
          z: center.z + Math.sin(angle) * 4.5,
        });
      }
      try {
        player.playSound("random.explode", { pitch: 0.95 + idx * 0.1, volume: 0.85 });
        player.playSound("mob.ghast.fireball", { pitch: 0.75, volume: 0.8 });
      } catch {
        // 無視
      }

      const targets = dim.getEntities({
        location: center,
        maxDistance: 9.0,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            12,
            talismanBonus
          )
        ) {
          const dx = target.location.x - center.x;
          const dz = target.location.z - center.z;
          const dist = Math.hypot(dx, dz) || 1;
          safeKnockback(target, (dx / dist) * 0.55, (dz / dist) * 0.55, 0.2);
        }
      }
    }, pulseDelays[idx]);
  }
}

function castBoltOfGransax(player: Player, skillDamage: number): void {
  const head = player.getHeadLocation();
  const start: Vector3 = { x: head.x, y: head.y - 0.15, z: head.z };
  const dir = normalize3(player.getViewDirection());
  const range = 28;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };
  const horiz = normalizeXZ(dir);

  spawnParticleLine(player.dimension, "elden:red_lightning", start, dir, range, 1.4);

  const candidates = player.dimension.getEntities({
    location: start,
    maxDistance: range + 2.0,
  });

  let impactPoint: Vector3 = end;
  let maxAlongDist = 0;

  for (const target of candidates) {
    if (!isValidCombatTarget(target, player)) continue;
    const center = getEntityCenter(target);
    const dist = distancePointToSegment(center, start, end);
    if (dist <= 1.9) {
      if (applySkillHit(player, target, skillDamage, EntityDamageCause.lightning, undefined, undefined, 24)) {
        safeKnockback(target, horiz.x * 1.1, horiz.z * 1.1, 0.35);
      }
      const along = (center.x - start.x) * dir.x + (center.y - start.y) * dir.y + (center.z - start.z) * dir.z;
      if (along > maxAlongDist) {
        maxAlongDist = along;
        impactPoint = center;
      }
    }
  }

  // 着弾点の落雷爆発（地形破壊なし）
  safeSpawnParticle(player.dimension, "elden:red_lightning", impactPoint);
  safeSpawnParticle(player.dimension, "elden:shockwave_dust", {
    x: impactPoint.x,
    y: impactPoint.y - 0.4,
    z: impactPoint.z,
  });
  try {
    player.dimension.playSound("ambient.weather.thunder", impactPoint, { pitch: 1.15, volume: 1.0 });
    player.playSound("item.trident.thunder", { pitch: 1.1, volume: 0.9 });
  } catch {
    // 無視
  }

  const splashTargets = player.dimension.getEntities({
    location: impactPoint,
    maxDistance: 4.5,
  });
  const splashDamage = Math.max(4, Math.round(skillDamage * 0.45));
  for (const target of splashTargets) {
    if (!isValidCombatTarget(target, player)) continue;
    applySkillHit(player, target, splashDamage, EntityDamageCause.lightning, undefined, undefined, 12);
  }
}

function castSwordOfNightAndFlame(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number
): boolean {
  if (player.isSneaking) {
    // 炎の薙ぎ払い: 前方120度 10m 扇状炎薙ぎ払い
    const altRemaining = getWeaponCooldownRemainingSec(player, ALT_NIGHT_FLAME_COOLDOWN_KEY);
    if (altRemaining > 0) {
      player.sendMessage(`§6[${weapon.altSkillNameJa ?? "炎の薙ぎ払い"}] §7クールダウン中（残り ${altRemaining.toFixed(1)}秒）`);
      return false;
    }

    setCooldown(player, ALT_NIGHT_FLAME_COOLDOWN_KEY, weapon.altSkillCooldownSec ?? 6.0);

    const origin: Vector3 = { x: player.location.x, y: player.location.y + 0.9, z: player.location.z };
    const forward = normalizeXZ(player.getViewDirection());
    const baseAngle = Math.atan2(forward.z, forward.x);
    const range = 10;

    // 120度扇状 (-60° 〜 +60°) パーティクル掃引
    for (let deg = -60; deg <= 60; deg += 20) {
      const rad = baseAngle + (deg * Math.PI) / 180;
      const rayDir: Vector3 = { x: Math.cos(rad), y: 0, z: Math.sin(rad) };
      spawnParticleLine(player.dimension, "elden:blasphemous_flame", origin, rayDir, range, 2.0);
    }

    try {
      player.playSound("mob.ghast.fireball", { pitch: 0.95, volume: 1.0 });
      player.playSound("mob.blaze.shoot", { pitch: 1.1, volume: 0.85 });
    } catch {
      // 無視
    }

    const candidates = player.dimension.getEntities({
      location: origin,
      maxDistance: range + 1.0,
    });
    const cosHalfArc = Math.cos((60 * Math.PI) / 180); // 0.5

    for (const target of candidates) {
      if (!isValidCombatTarget(target, player)) continue;
      const dx = target.location.x - origin.x;
      const dz = target.location.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range || dist < 0.01) continue;
      const dot = (dx / dist) * forward.x + (dz / dist) * forward.z;
      if (dot >= cosHalfArc) {
        if (applySkillHit(player, target, skillDamage, EntityDamageCause.fire, undefined, undefined, 18)) {
          safeKnockback(target, (dx / dist) * 0.95, (dz / dist) * 0.95, 0.3);
          try {
            target.setOnFire(4, true);
          } catch {
            // 無視
          }
        }
      }
    }
    return true;
  }

  // 通常使用: 夜の彗星 (前方16m comet_beam 貫通ビーム)
  const head = player.getHeadLocation();
  const start: Vector3 = { x: head.x, y: head.y - 0.15, z: head.z };
  const dir = normalize3(player.getViewDirection());
  const range = 16;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };
  const horiz = normalizeXZ(dir);

  spawnParticleLine(player.dimension, "elden:comet_beam", start, dir, range, 1.25);
  try {
    player.playSound("mob.warden.sonic_boom", { pitch: 1.5, volume: 0.85 });
    player.playSound("random.orb", { pitch: 1.4, volume: 0.7 });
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
    if (dist <= 2.0) {
      if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, 18)) {
        safeKnockback(target, horiz.x * 0.75, horiz.z * 0.75, 0.2);
      }
    }
  }
  return true;
}

function castEleonorasPoleblade(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const spinDelays = [0, 5, 10, 15];
  for (let idx = 0; idx < spinDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const horiz = normalizeXZ(player.getViewDirection());
      safeKnockback(player, horiz.x * 1.15, horiz.z * 1.15, 0.12);

      const center: Vector3 = {
        x: player.location.x + horiz.x * 1.4,
        y: player.location.y + 1.0,
        z: player.location.z + horiz.z * 1.4,
      };
      safeSpawnParticle(player.dimension, "elden:slash_arc_crimson", center);
      safeSpawnParticle(player.dimension, "elden:blood_slash", center);
      try {
        player.playSound("item.trident.riptide_2", { pitch: 1.3 + idx * 0.1, volume: 0.85 });
      } catch {
        // 無視
      }

      const targets = player.dimension.getEntities({
        location: player.location,
        maxDistance: 4.2,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            Math.round(weapon.poiseDamage * 0.55),
            talismanBonus
          )
        ) {
          safeKnockback(target, horiz.x * 0.35, horiz.z * 0.35, 0.12);
        }
      }
    }, spinDelays[idx]);
  }
}

function castBloodhoundsFang(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const horiz = normalizeXZ(player.getViewDirection());
  const slashCenter: Vector3 = {
    x: player.location.x + horiz.x * 2.4,
    y: player.location.y + 1.1,
    z: player.location.z + horiz.z * 2.4,
  };

  // 前方強斬り上げ
  safeSpawnParticle(player.dimension, "elden:slash_arc_crimson", slashCenter);
  safeSpawnParticle(player.dimension, "elden:blood_slash", slashCenter);
  try {
    player.playSound("item.trident.riptide_1", { pitch: 1.15, volume: 0.95 });
  } catch {
    // 無視
  }

  const targets = player.dimension.getEntities({
    location: slashCenter,
    maxDistance: 3.6,
  });
  for (const target of targets) {
    if (!isValidCombatTarget(target, player)) continue;
    if (
      applySkillHit(
        player,
        target,
        skillDamage,
        EntityDamageCause.magic,
        weapon.skillStatus,
        armorBonus,
        26,
        talismanBonus
      )
    ) {
      safeKnockback(target, horiz.x * 0.55, horiz.z * 0.55, 0.55);
    }
  }

  // 直後に後方へ無敵高速ステップ
  system.runTimeout(() => {
    if (!player.isValid) return;
    try {
      player.addEffect("resistance", 10, { amplifier: 4, showParticles: false });
    } catch {
      // 無視
    }
    safeSpawnParticle(player.dimension, "elden:dodge_trail", {
      x: player.location.x,
      y: player.location.y + 0.7,
      z: player.location.z,
    });
    safeKnockback(player, -horiz.x * 1.75, -horiz.z * 1.75, 0.22);
    try {
      player.playSound("mob.phantom.flap", { pitch: 1.6, volume: 0.8 });
    } catch {
      // 無視
    }
  }, 4);
}

function castGoldenHalberd(player: Player, weapon: WeaponDefinition, skillDamage: number): void {
  const origin: Vector3 = { ...player.location };
  const dim = player.dimension;

  // 周囲10mの味方プレイヤー全員に攻撃・防御バフ（12秒 = 240 tick）
  try {
    const allies = dim.getPlayers({
      location: origin,
      maxDistance: 10,
    });
    for (const ally of allies) {
      if (!ally.isValid) continue;
      try {
        ally.addEffect("strength", 240, { amplifier: 0, showParticles: false });
        ally.addEffect("resistance", 240, { amplifier: 0, showParticles: false });
        safeSpawnParticle(dim, "elden:golden_wave", {
          x: ally.location.x,
          y: ally.location.y + 0.9,
          z: ally.location.z,
        });
      } catch {
        // 無視
      }
    }
  } catch {
    // 無視
  }

  // 周囲6mへ黄金衝撃波
  safeSpawnParticle(dim, "elden:golden_wave", { x: origin.x, y: origin.y + 0.8, z: origin.z });
  for (let k = 0; k < 6; k++) {
    const angle = (Math.PI * 2 * k) / 6;
    safeSpawnParticle(dim, "elden:golden_wave", {
      x: origin.x + Math.cos(angle) * 3.5,
      y: origin.y + 0.8,
      z: origin.z + Math.sin(angle) * 3.5,
    });
  }
  try {
    player.playSound("beacon.activate", { pitch: 1.3, volume: 1.0 });
    player.playSound("random.levelup", { pitch: 1.15, volume: 0.7 });
  } catch {
    // 無視
  }

  const targets = dim.getEntities({
    location: origin,
    maxDistance: 6.0,
  });
  const poiseDmg = Math.round(weapon.poiseDamage * 1.25);
  for (const target of targets) {
    if (!isValidCombatTarget(target, player)) continue;
    if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, poiseDmg)) {
      const dx = target.location.x - origin.x;
      const dz = target.location.z - origin.z;
      const dist = Math.hypot(dx, dz) || 1;
      safeKnockback(target, (dx / dist) * 0.9, (dz / dist) * 0.9, 0.32);
    }
  }
}

function castAxeOfGodfrey(player: Player, skillDamage: number): void {
  const pulseDelays = [0, 8];
  const waveMultipliers = [0.65, 0.55];
  const poiseValues = [26, 22];

  for (let idx = 0; idx < pulseDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const origin: Vector3 = { ...player.location };
      const dim = player.dimension;
      const ringRadius = idx === 0 ? 3.5 : 5.5;

      safeSpawnParticle(dim, "elden:earthshaker_wave", { x: origin.x, y: origin.y + 0.4, z: origin.z });
      safeSpawnParticle(dim, "elden:shockwave_dust", { x: origin.x, y: origin.y + 0.5, z: origin.z });
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI * 2 * k) / 6;
        safeSpawnParticle(dim, "elden:earthshaker_wave", {
          x: origin.x + Math.cos(angle) * ringRadius,
          y: origin.y + 0.35,
          z: origin.z + Math.sin(angle) * ringRadius,
        });
        if (k % 2 === 0) {
          safeSpawnParticle(dim, "elden:shockwave_dust", {
            x: origin.x + Math.cos(angle) * (ringRadius + 1.2),
            y: origin.y + 0.4,
            z: origin.z + Math.sin(angle) * (ringRadius + 1.2),
          });
        }
      }

      try {
        player.playSound("random.explode", { pitch: 0.6 + idx * 0.1, volume: 1.0 });
        player.playSound("mob.ravager.roar", { pitch: 0.85, volume: 0.9 });
      } catch {
        // 無視
      }

      const targets = dim.getEntities({
        location: origin,
        maxDistance: 8.0,
      });
      const hitDamage = Math.max(4, Math.round(skillDamage * waveMultipliers[idx]));
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (
          applySkillHit(
            player,
            target,
            hitDamage,
            EntityDamageCause.magic,
            undefined,
            undefined,
            poiseValues[idx]
          )
        ) {
          const dx = target.location.x - origin.x;
          const dz = target.location.z - origin.z;
          const dist = Math.hypot(dx, dz) || 1;
          safeKnockback(target, (dx / dist) * 1.55, (dz / dist) * 1.55, 0.7);
        }
      }
    }, pulseDelays[idx]);
  }
}

function castDragonKingsCragblade(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  try {
    player.addEffect("resistance", 16, { amplifier: 4, showParticles: false });
    player.playSound("item.trident.thunder", { pitch: 1.1, volume: 1.0 });
  } catch {
    // 無視
  }

  safeKnockback(player, horiz.x * 2.1, horiz.z * 2.1, 0.25);

  // 赤雷雲化突進中の軌跡＋接触ダメージ
  for (const dashDelay of [0, 4]) {
    system.runTimeout(() => {
      if (!player.isValid) return;
      const pos: Vector3 = { x: player.location.x, y: player.location.y + 0.9, z: player.location.z };
      safeSpawnParticle(player.dimension, "elden:thundercloud_dash", pos);
      safeSpawnParticle(player.dimension, "elden:red_lightning", pos);

      const rushTargets = player.dimension.getEntities({
        location: pos,
        maxDistance: 3.2,
      });
      const rushDmg = Math.max(3, Math.round(skillDamage * 0.3));
      for (const target of rushTargets) {
        if (!isValidCombatTarget(target, player)) continue;
        applySkillHit(player, target, rushDmg, EntityDamageCause.lightning, undefined, undefined, 10);
      }
    }, dashDelay);
  }

  // 着弾点5mに落雷爆発
  system.runTimeout(() => {
    if (!player.isValid) return;
    const impact: Vector3 = { ...player.location };
    const dim = player.dimension;

    safeSpawnParticle(dim, "elden:red_lightning", { x: impact.x, y: impact.y + 0.9, z: impact.z });
    safeSpawnParticle(dim, "elden:thundercloud_dash", { x: impact.x, y: impact.y + 1.1, z: impact.z });
    safeSpawnParticle(dim, "elden:shockwave_dust", { x: impact.x, y: impact.y + 0.35, z: impact.z });
    for (let k = 0; k < 4; k++) {
      const angle = (Math.PI * 2 * k) / 4;
      safeSpawnParticle(dim, "elden:red_lightning", {
        x: impact.x + Math.cos(angle) * 2.8,
        y: impact.y + 0.8,
        z: impact.z + Math.sin(angle) * 2.8,
      });
    }
    try {
      dim.playSound("ambient.weather.thunder", impact, { pitch: 1.0, volume: 1.0 });
      player.playSound("random.explode", { pitch: 0.8, volume: 0.95 });
    } catch {
      // 無視
    }

    const targets = dim.getEntities({
      location: impact,
      maxDistance: 5.0,
    });
    for (const target of targets) {
      if (!isValidCombatTarget(target, player)) continue;
      if (applySkillHit(player, target, skillDamage, EntityDamageCause.lightning, undefined, undefined, 30)) {
        const dx = target.location.x - impact.x;
        const dz = target.location.z - impact.z;
        const dist = Math.hypot(dx, dz) || 1;
        safeKnockback(target, (dx / dist) * 1.15, (dz / dist) * 1.15, 0.55);
      }
    }
  }, 10);
}

function castGreatsword(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  safeKnockback(player, horiz.x * 1.45, horiz.z * 1.45, 0.14);

  const strikeCenter: Vector3 = {
    x: player.location.x + horiz.x * 2.4,
    y: player.location.y + 1.0,
    z: player.location.z + horiz.z * 2.4,
  };
  safeSpawnParticle(player.dimension, "elden:shockwave_dust", {
    x: strikeCenter.x,
    y: player.location.y + 0.35,
    z: strikeCenter.z,
  });
  safeSpawnParticle(player.dimension, "elden:slash_arc_gold", strikeCenter);
  try {
    player.playSound("item.trident.riptide_1", { pitch: 0.75, volume: 1.0 });
    player.playSound("random.explode", { pitch: 0.65, volume: 0.85 });
  } catch {
    // 無視
  }

  const targets = player.dimension.getEntities({
    location: strikeCenter,
    maxDistance: 3.6,
  });
  for (const target of targets) {
    if (!isValidCombatTarget(target, player)) continue;
    // 巨人狩り: 超高体勢削り（poise 45相当）＋大打ち上げ
    if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, 45)) {
      safeKnockback(target, horiz.x * 0.55, horiz.z * 0.55, 0.85);
    }
  }
}

function castMisericorde(player: Player, skillDamage: number): void {
  const head = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const horiz = normalizeXZ(dir);
  const start: Vector3 = { x: head.x, y: head.y - 0.3, z: head.z };
  const range = 5.5;
  const end: Vector3 = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };

  try {
    player.addEffect("resistance", 10, { amplifier: 4, showParticles: false });
    player.playSound("mob.phantom.flap", { pitch: 1.65, volume: 0.9 });
    player.playSound("item.trident.throw", { pitch: 1.45, volume: 0.8 });
  } catch {
    // 無視
  }

  safeSpawnParticle(player.dimension, "elden:dodge_trail", {
    x: player.location.x,
    y: player.location.y + 0.7,
    z: player.location.z,
  });
  spawnParticleLine(player.dimension, "elden:slash_arc_cyan", start, dir, range, 1.5);
  safeKnockback(player, horiz.x * 1.95, horiz.z * 1.95, 0.12);

  const candidates = player.dimension.getEntities({
    location: start,
    maxDistance: range + 1.5,
  });
  for (const target of candidates) {
    if (!isValidCombatTarget(target, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(target), start, end);
    if (dist <= 1.8) {
      applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, 14);
    }
  }
}

function castDeathsPoker(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const origin: Vector3 = { x: player.location.x, y: player.location.y + 0.35, z: player.location.z };
  const horiz = normalizeXZ(player.getViewDirection());
  const dim = player.dimension;
  const hitIds = new Set<string>();

  try {
    player.playSound("mob.ghast.fireball", { pitch: 0.8, volume: 0.95 });
    player.playSound("random.glass", { pitch: 1.15, volume: 0.85 });
  } catch {
    // 無視
  }

  // 前方15mを5段階(各3m)で地面這い霊炎波として展開
  const stepDelays = [0, 2, 4, 6, 8];
  for (let s = 0; s < stepDelays.length; s++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const segStartDist = s * 3;
      const segEndDist = (s + 1) * 3;
      const segStart: Vector3 = {
        x: origin.x + horiz.x * segStartDist,
        y: origin.y,
        z: origin.z + horiz.z * segStartDist,
      };
      const segEnd: Vector3 = {
        x: origin.x + horiz.x * segEndDist,
        y: origin.y,
        z: origin.z + horiz.z * segEndDist,
      };

      for (let d = segStartDist + 0.8; d <= segEndDist; d += 1.1) {
        const pLoc: Vector3 = {
          x: origin.x + horiz.x * d,
          y: origin.y,
          z: origin.z + horiz.z * d,
        };
        safeSpawnParticle(dim, "elden:ghostflame_wave", pLoc);
        if (s % 2 === 0) {
          safeSpawnParticle(dim, "elden:frost_burst", pLoc);
        }
      }

      let candidates: Entity[] = [];
      try {
        candidates = dim.getEntities({
          location: segEnd,
          maxDistance: 4.0,
        });
      } catch {
        return;
      }

      for (const target of candidates) {
        if (hitIds.has(target.id) || !isValidCombatTarget(target, player)) continue;
        const center = getEntityCenter(target);
        const dist = distancePointToSegment(
          { x: center.x, y: origin.y, z: center.z },
          segStart,
          segEnd
        );
        if (dist <= 2.2 && Math.abs(target.location.y - origin.y) <= 2.5) {
          hitIds.add(target.id);
          if (
            applySkillHit(
              player,
              target,
              skillDamage,
              EntityDamageCause.magic,
              weapon.skillStatus,
              armorBonus,
              26,
              talismanBonus
            )
          ) {
            safeKnockback(target, horiz.x * 0.55, horiz.z * 0.55, 0.2);
          }
        }
      }
    }, stepDelays[s]);
  }
}

function castWingedScythe(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const horiz = normalizeXZ(player.getViewDirection());
  safeKnockback(player, horiz.x * 0.95, horiz.z * 0.95, 0.54);

  try {
    player.playSound("mob.phantom.flap", { pitch: 1.25, volume: 0.95 });
  } catch {
    // 無視
  }

  const slashDelays = [0, 7];
  for (let idx = 0; idx < slashDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;
      const curHoriz = normalizeXZ(player.getViewDirection());
      const center: Vector3 = {
        x: player.location.x + curHoriz.x * 2.0,
        y: player.location.y + 1.1,
        z: player.location.z + curHoriz.z * 2.0,
      };
      safeSpawnParticle(player.dimension, "elden:angel_wings_slash", center);
      safeSpawnParticle(player.dimension, "elden:slash_arc_gold", center);
      try {
        player.playSound("item.trident.riptide_2", { pitch: 1.25 + idx * 0.15, volume: 0.95 });
      } catch {
        // 無視
      }

      const targets = player.dimension.getEntities({
        location: center,
        maxDistance: 4.5,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            15,
            talismanBonus
          )
        ) {
          safeKnockback(target, curHoriz.x * 0.5, curHoriz.z * 0.5, idx === 1 ? 0.35 : 0.18);
        }
      }
    }, slashDelays[idx]);
  }
}

function castRuinsGreatsword(player: Player, skillDamage: number): void {
  const origin: Vector3 = { x: player.location.x, y: player.location.y + 0.4, z: player.location.z };
  const horiz = normalizeXZ(player.getViewDirection());
  const dim = player.dimension;
  const hitIds = new Set<string>();

  try {
    player.playSound("random.explode", { pitch: 0.65, volume: 1.0 });
    player.playSound("mob.endermen.portal", { pitch: 0.75, volume: 0.85 });
  } catch {
    // 無視
  }

  // 前方18m一直線に時間差6段(各3m)の重力岩石衝撃波
  const waveDelays = [0, 3, 6, 9, 12, 15];
  for (let s = 0; s < waveDelays.length; s++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const distCenter = (s + 0.5) * 3.0;
      const pos: Vector3 = {
        x: origin.x + horiz.x * distCenter,
        y: origin.y,
        z: origin.z + horiz.z * distCenter,
      };
      safeSpawnParticle(dim, "elden:gravity_wave", { x: pos.x, y: pos.y + 0.5, z: pos.z });
      safeSpawnParticle(dim, "elden:earthshaker_wave", pos);

      try {
        dim.playSound("random.explode", pos, { pitch: 0.75 + s * 0.05, volume: 0.65 });
      } catch {
        // 無視
      }

      let candidates: Entity[] = [];
      try {
        candidates = dim.getEntities({
          location: pos,
          maxDistance: 3.4,
        });
      } catch {
        return;
      }

      for (const target of candidates) {
        if (hitIds.has(target.id) || !isValidCombatTarget(target, player)) continue;
        if (Math.abs(target.location.y - origin.y) > 3.0) continue;
        hitIds.add(target.id);
        if (applySkillHit(player, target, skillDamage, EntityDamageCause.magic, undefined, undefined, 36)) {
          safeKnockback(target, horiz.x * 0.65, horiz.z * 0.65, 0.72);
        }
      }
    }, waveDelays[s]);
  }
}

function castGiantCrusher(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  try {
    player.addEffect("resistance", 18, { amplifier: 4, showParticles: false });
    player.playSound("item.trident.riptide_1", { pitch: 0.72, volume: 1.0 });
  } catch {
    // 無視
  }
  safeKnockback(player, horiz.x * 1.35, horiz.z * 1.35, 0.72);

  activeGreataxeLeaps.push({
    playerId: player.id,
    startTick: system.currentTick,
    damage: skillDamage,
    kind: "giant_crusher",
    horiz,
  });
}

function castBlackKnife(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const head = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const horiz = normalizeXZ(dir);

  try {
    player.addEffect("resistance", 10, { amplifier: 4, showParticles: false });
    player.playSound("mob.phantom.flap", { pitch: 1.45, volume: 0.85 });
  } catch {
    // 無視
  }
  safeKnockback(player, horiz.x * 0.45, horiz.z * 0.45, 0.42);

  const launchDir = dir;
  const launchOrigin: Vector3 = { x: head.x, y: head.y - 0.1, z: head.z };

  system.runTimeout(() => {
    if (!player.isValid) return;
    const curHead = player.getHeadLocation();
    const start: Vector3 = {
      x: curHead.x || launchOrigin.x,
      y: (curHead.y || launchOrigin.y) - 0.2,
      z: curHead.z || launchOrigin.z,
    };
    const range = 20;
    const end: Vector3 = {
      x: start.x + launchDir.x * range,
      y: start.y + launchDir.y * range,
      z: start.z + launchDir.z * range,
    };
    const lHoriz = normalizeXZ(launchDir);

    spawnWideSlashArcLine(
      player.dimension,
      "elden:slash_arc_destined",
      "elden:destined_death",
      start,
      launchDir,
      range,
      1.35,
      1.15
    );
    try {
      player.playSound("mob.wither.shoot", { pitch: 1.35, volume: 0.95 });
      player.playSound("item.trident.throw", { pitch: 1.3, volume: 0.85 });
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
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            18,
            talismanBonus
          )
        ) {
          safeKnockback(target, lHoriz.x * 0.75, lHoriz.z * 0.75, 0.25);
          try {
            target.addEffect("wither", 120, { amplifier: 1, showParticles: true });
            target.addEffect("weakness", 120, { amplifier: 0, showParticles: false });
          } catch {
            // 無視
          }
        }
      }
    }
  }, 4);
}

function castMarikasHammer(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  try {
    player.addEffect("resistance", 18, { amplifier: 4, showParticles: false });
    player.playSound("item.trident.riptide_3", { pitch: 1.0, volume: 1.0 });
  } catch {
    // 無視
  }
  safeKnockback(player, horiz.x * 0.9, horiz.z * 0.9, 0.65);

  activeGreataxeLeaps.push({
    playerId: player.id,
    startTick: system.currentTick,
    damage: skillDamage,
    kind: "marikas_hammer",
    horiz,
  });
}

function castRoyalGreatsword(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const horiz = normalizeXZ(player.getViewDirection());
  try {
    player.addEffect("resistance", 18, { amplifier: 4, showParticles: false });
    player.playSound("item.trident.riptide_1", { pitch: 0.95, volume: 1.0 });
  } catch {
    // 無視
  }
  safeKnockback(player, horiz.x * 1.35, horiz.z * 1.35, 0.6);

  activeGreataxeLeaps.push({
    playerId: player.id,
    startTick: system.currentTick,
    damage: skillDamage,
    kind: "royal_greatsword",
    horiz,
    weapon,
    armorBonus,
    talismanBonus,
  });
}

function castNagakiba(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number,
  armorBonus: EquippedArmorBonus,
  talismanBonus: EquippedTalismanBonus
): void {
  const spinDelays = [0, 7];
  for (let idx = 0; idx < spinDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const center: Vector3 = { x: player.location.x, y: player.location.y + 1.0, z: player.location.z };
      const dim = player.dimension;
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI * 2 * k) / 6 + idx * 0.5;
        const pos: Vector3 = {
          x: center.x + Math.cos(angle) * 2.8,
          y: center.y,
          z: center.z + Math.sin(angle) * 2.8,
        };
        safeSpawnParticle(dim, "elden:slash_arc_crimson", pos);
        if (k % 2 === 0) {
          safeSpawnParticle(dim, "elden:blood_slash", pos);
        }
      }
      try {
        player.playSound("item.trident.riptide_2", { pitch: 1.2 + idx * 0.14, volume: 0.95 });
      } catch {
        // 無視
      }

      const targets = dim.getEntities({
        location: center,
        maxDistance: 4.5,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (
          applySkillHit(
            player,
            target,
            skillDamage,
            EntityDamageCause.magic,
            weapon.skillStatus,
            armorBonus,
            14,
            talismanBonus
          )
        ) {
          const dx = target.location.x - center.x;
          const dz = target.location.z - center.z;
          const dist = Math.hypot(dx, dz) || 1;
          safeKnockback(target, (dx / dist) * 0.45, (dz / dist) * 0.45, 0.16);
        }
      }
    }, spinDelays[idx]);
  }
}

function castVykesWarSpear(player: Player, skillDamage: number): void {
  const horiz = normalizeXZ(player.getViewDirection());
  try {
    player.addEffect("resistance", 18, { amplifier: 4, showParticles: false });
    player.playSound("mob.blaze.shoot", { pitch: 1.15, volume: 0.9 });
  } catch {
    // 無視
  }
  safeKnockback(player, horiz.x * 1.45, horiz.z * 1.45, 0.56);

  activeGreataxeLeaps.push({
    playerId: player.id,
    startTick: system.currentTick,
    damage: skillDamage,
    kind: "vykes_war_spear",
    horiz,
  });
}

function castGiantsRedBraid(player: Player, skillDamage: number): void {
  const spinDelays = [0, 8];
  const spinDamage = Math.max(4, Math.round(skillDamage * 0.6));

  for (let idx = 0; idx < spinDelays.length; idx++) {
    system.runTimeout(() => {
      if (!player.isValid) return;

      const center: Vector3 = { x: player.location.x, y: player.location.y + 0.9, z: player.location.z };
      const dim = player.dimension;
      for (let k = 0; k < 8; k++) {
        const angle = (Math.PI * 2 * k) / 8 + idx * 0.4;
        const r = k % 2 === 0 ? 3.5 : 5.2;
        safeSpawnParticle(dim, "elden:blasphemous_flame", {
          x: center.x + Math.cos(angle) * r,
          y: center.y,
          z: center.z + Math.sin(angle) * r,
        });
      }
      try {
        player.playSound("mob.blaze.shoot", { pitch: 0.95 + idx * 0.1, volume: 0.95 });
        player.playSound("mob.player.attack.sweep", { pitch: 0.85, volume: 0.95 });
      } catch {
        // 無視
      }

      const targets = dim.getEntities({
        location: center,
        maxDistance: 6.0,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        if (applySkillHit(player, target, spinDamage, EntityDamageCause.fire, undefined, undefined, 16)) {
          const dx = target.location.x - center.x;
          const dz = target.location.z - center.z;
          const dist = Math.hypot(dx, dz) || 1;
          safeKnockback(target, (dx / dist) * 0.65, (dz / dist) * 0.65, 0.22);
          try {
            target.setOnFire(3, true);
          } catch {
            // 無視
          }
        }
      }
    }, spinDelays[idx]);
  }
}

function castCarianRegalScepter(
  player: Player,
  weapon: WeaponDefinition,
  skillDamage: number
): boolean {
  if (player.isSneaking) {
    const altRemaining = getWeaponCooldownRemainingSec(player, ALT_CARIAN_COOLDOWN_KEY);
    if (altRemaining > 0) {
      player.sendMessage(`§b[${weapon.altSkillNameJa ?? "カーリアの回転魔術"}] §7クールダウン中（残り ${altRemaining.toFixed(1)}秒）`);
      return false;
    }

    setCooldown(player, ALT_CARIAN_COOLDOWN_KEY, weapon.altSkillCooldownSec ?? 4.5);
    const pulseDamage = Math.max(3, Math.round(skillDamage * 0.35));
    const existing = activeCarianSpins.find((s) => s.playerId === player.id);
    if (existing) {
      existing.endTick = system.currentTick + 60;
      existing.pulseDamage = pulseDamage;
    } else {
      activeCarianSpins.push({
        playerId: player.id,
        endTick: system.currentTick + 60,
        lastHitTick: system.currentTick - 8,
        pulseDamage,
        angleStep: 0,
      });
    }

    try {
      player.playSound("item.trident.riptide_3", { pitch: 1.4, volume: 0.9 });
      player.playSound("random.orb", { pitch: 1.5, volume: 0.8 });
    } catch {
      // 無視
    }
    return true;
  }

  // レナラの満月: 22m 大型追尾魔力月弾 + 爆発
  const head = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const startPos: Vector3 = {
    x: head.x + dir.x * 1.2,
    y: head.y - 0.1 + dir.y * 1.2,
    z: head.z + dir.z * 1.2,
  };

  activeGlintstoneBolts.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    pos: startPos,
    dir,
    remainingSteps: 8, // 4 tick ごとに 2.75m 進行 = 約22m
    damage: skillDamage,
    isFullMoon: true,
  });

  safeSpawnParticle(player.dimension, "elden:glintstone_beam", startPos);
  safeSpawnParticle(player.dimension, "elden:comet_beam", startPos);
  try {
    player.playSound("beacon.activate", { pitch: 1.45, volume: 0.9 });
    player.playSound("random.orb", { pitch: 1.2, volume: 0.85 });
  } catch {
    // 無視
  }
  return true;
}

export function handleWeaponUse(player: Player, itemStack: ItemStack): void {
  if (!player || !player.isValid || !itemStack) return;

  const weapon = WEAPONS[itemStack.typeId];
  if (!weapon) return;
  if (weapon.id === "elden:golden_order_seal") return;

  const stats = getPlayerStats(player);
  const armorBonus = getEquippedArmorBonus(player);
  const talismanBonus = getEquippedTalismanBonus(player);
  const comboMult = notifyTalismanHitCombo(player);
  const upgradeLv = getWeaponUpgradeLevel(itemStack);
  void upgradeLv;
  const skillDamage = Math.max(
    4,
    Math.round(calculateSkillDamage(stats, weapon, armorBonus, itemStack, talismanBonus) * comboMult)
  );

  // スニーク時に別CD管理する武器
  if (weapon.id === "elden:glintstone_staff" && player.isSneaking) {
    castGlintstoneStaff(player, weapon, skillDamage);
    return;
  }
  if (weapon.id === "elden:sword_of_night_and_flame" && player.isSneaking) {
    castSwordOfNightAndFlame(player, weapon, skillDamage);
    return;
  }
  if (weapon.id === "elden:carian_regal_scepter" && player.isSneaking) {
    castCarianRegalScepter(player, weapon, skillDamage);
    return;
  }

  const remaining = getWeaponCooldownRemainingSec(player, weapon.id);
  if (remaining > 0) {
    player.sendMessage(`§e[${weapon.skillNameJa}] §7クールダウン中（残り ${remaining.toFixed(1)}秒）`);
    return;
  }

  setCooldown(player, weapon.id, weapon.skillCooldownSec);

  switch (weapon.id) {
    case "elden:moonveil":
      castMoonveil(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:rivers_of_blood":
      castRiversOfBlood(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:dark_moon_greatsword":
      castDarkMoonGreatsword(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:starscourge_greatsword":
      castStarscourgeGreatsword(player, skillDamage);
      break;
    case "elden:hand_of_malenia":
      castHandOfMalenia(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:glintstone_staff":
      castGlintstoneStaff(player, weapon, skillDamage);
      break;
    case "elden:antspur_rapier":
      castAntspurRapier(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:executioners_greataxe":
      castExecutionersGreataxe(player, skillDamage);
      break;
    case "elden:blasphemous_blade":
      castBlasphemousBlade(player, skillDamage);
      break;
    case "elden:sacred_relic_sword":
      castSacredRelicSword(player, skillDamage);
      break;
    case "elden:malikeths_black_blade":
      castMalikethsBlackBlade(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:mohgwyns_sacred_spear":
      castMohgwynsSacredSpear(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:bolt_of_gransax":
      castBoltOfGransax(player, skillDamage);
      break;
    case "elden:sword_of_night_and_flame":
      castSwordOfNightAndFlame(player, weapon, skillDamage);
      break;
    case "elden:eleonoras_poleblade":
      castEleonorasPoleblade(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:bloodhounds_fang":
      castBloodhoundsFang(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:golden_halberd":
      castGoldenHalberd(player, weapon, skillDamage);
      break;
    case "elden:axe_of_godfrey":
      castAxeOfGodfrey(player, skillDamage);
      break;
    case "elden:dragon_kings_cragblade":
      castDragonKingsCragblade(player, skillDamage);
      break;
    case "elden:greatsword":
      castGreatsword(player, skillDamage);
      break;
    case "elden:misericorde":
      castMisericorde(player, skillDamage);
      break;
    case "elden:deaths_poker":
      castDeathsPoker(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:winged_scythe":
      castWingedScythe(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:ruins_greatsword":
      castRuinsGreatsword(player, skillDamage);
      break;
    case "elden:giant_crusher":
      castGiantCrusher(player, skillDamage);
      break;
    case "elden:black_knife":
      castBlackKnife(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:marikas_hammer":
      castMarikasHammer(player, skillDamage);
      break;
    case "elden:royal_greatsword":
      castRoyalGreatsword(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:nagakiba":
      castNagakiba(player, weapon, skillDamage, armorBonus, talismanBonus);
      break;
    case "elden:vykes_war_spear":
      castVykesWarSpear(player, skillDamage);
      break;
    case "elden:giants_red_braid":
      castGiantsRedBraid(player, skillDamage);
      break;
    case "elden:carian_regal_scepter":
      castCarianRegalScepter(player, weapon, skillDamage);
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
    const armorBonus = getEquippedArmorBonus(player);
    const talismanBonus = getEquippedTalismanBonus(player);
    const held = getPlayerHeldWeaponItem(player);
    const staffItem = held?.typeId === "elden:glintstone_staff" ? held : undefined;
    const pulseDamage = Math.max(
      3,
      Math.round(calculateSkillDamage(stats, weapon, armorBonus, staffItem, talismanBonus) * 0.45)
    );

    const head = player.getHeadLocation();
    const start: Vector3 = { x: head.x, y: head.y - 0.15, z: head.z };
    const dir = normalize3(player.getViewDirection());
    const range = 18;
    const end: Vector3 = {
      x: start.x + dir.x * range,
      y: start.y + dir.y * range,
      z: start.z + dir.z * range,
    };

    spawnParticleLine(player.dimension, "elden:comet_beam", start, dir, range, 1.5);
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
        applySkillHit(player, target, pulseDamage, EntityDamageCause.magic, undefined, undefined, 4);
      }
    }
  }
}

function triggerFullMoonExplosion(
  owner: Player,
  dim: Dimension,
  center: Vector3,
  damage: number
): void {
  safeSpawnParticle(dim, "elden:glintstone_beam", center);
  safeSpawnParticle(dim, "elden:comet_beam", center);
  safeSpawnParticle(dim, "elden:shockwave_dust", center);
  for (let k = 0; k < 4; k++) {
    const angle = (Math.PI * 2 * k) / 4;
    safeSpawnParticle(dim, "elden:glintstone_beam", {
      x: center.x + Math.cos(angle) * 2.4,
      y: center.y,
      z: center.z + Math.sin(angle) * 2.4,
    });
  }
  try {
    dim.playSound("random.explode", center, { pitch: 0.9, volume: 0.95 });
    owner.playSound("mob.warden.sonic_boom", { pitch: 1.4, volume: 0.7 });
  } catch {
    // 無視
  }

  const targets = dim.getEntities({
    location: center,
    maxDistance: 4.5,
  });
  for (const target of targets) {
    if (!isValidCombatTarget(target, owner)) continue;
    if (applySkillHit(owner, target, damage, EntityDamageCause.magic, undefined, undefined, 28)) {
      const dx = target.location.x - center.x;
      const dz = target.location.z - center.z;
      const dist = Math.hypot(dx, dz) || 1;
      safeKnockback(target, (dx / dist) * 0.95, (dz / dist) * 0.95, 0.35);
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
      const seekRadius = bolt.isFullMoon ? 7.0 : 5.0;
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

    const stepLength = bolt.isFullMoon ? 2.75 : 3.3;
    const nextPos: Vector3 = {
      x: bolt.pos.x + bolt.dir.x * stepLength,
      y: bolt.pos.y + bolt.dir.y * stepLength,
      z: bolt.pos.z + bolt.dir.z * stepLength,
    };

    try {
      dim.spawnParticle("elden:glintstone_beam", nextPos);
      if (bolt.isFullMoon) {
        dim.spawnParticle("elden:comet_beam", nextPos);
      }
      const hitCandidates = dim.getEntities({
        location: nextPos,
        maxDistance: bolt.isFullMoon ? 3.2 : 2.6,
      });

      let hitTarget: Entity | undefined;
      const hitThreshold = bolt.isFullMoon ? 2.2 : 1.8;
      for (const candidate of hitCandidates) {
        if (!isValidCombatTarget(candidate, owner)) continue;
        const dist = distancePointToSegment(getEntityCenter(candidate), bolt.pos, nextPos);
        if (dist <= hitThreshold) {
          hitTarget = candidate;
          break;
        }
      }

      if (hitTarget) {
        if (bolt.isFullMoon) {
          triggerFullMoonExplosion(owner, dim, getEntityCenter(hitTarget), bolt.damage);
        } else {
          applySkillHit(owner, hitTarget, bolt.damage, EntityDamageCause.magic, undefined, undefined, 8);
          const horiz = normalizeXZ(bolt.dir);
          safeKnockback(hitTarget, horiz.x * 0.35, horiz.z * 0.35, 0.14);
          dim.spawnParticle("elden:glintstone_beam", getEntityCenter(hitTarget));
          owner.playSound("random.orb", { pitch: 0.9, volume: 0.75 });
        }
        activeGlintstoneBolts.splice(i, 1);
        continue;
      }
    } catch {
      activeGlintstoneBolts.splice(i, 1);
      continue;
    }

    bolt.pos = nextPos;
    bolt.remainingSteps -= 1;
    if (bolt.isFullMoon && bolt.remainingSteps <= 0) {
      triggerFullMoonExplosion(owner, dim, nextPos, bolt.damage);
      activeGlintstoneBolts.splice(i, 1);
    }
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
        dim.spawnParticle("elden:rot_blossom", {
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
        applySkillHit(
          owner,
          target,
          2,
          EntityDamageCause.magic,
          { type: "scarlet_rot", amount: 16 },
          zone.armorBonus,
          undefined,
          zone.talismanBonus
        );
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
    const dim = player.dimension;

    if (leap.kind === "giant_crusher") {
      safeSpawnParticle(dim, "elden:earthshaker_wave", { x: center.x, y: center.y + 0.35, z: center.z });
      safeSpawnParticle(dim, "elden:shockwave_dust", { x: center.x, y: center.y + 0.45, z: center.z });
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI * 2 * k) / 6;
        safeSpawnParticle(dim, "elden:earthshaker_wave", {
          x: center.x + Math.cos(angle) * 3.5,
          y: center.y + 0.3,
          z: center.z + Math.sin(angle) * 3.5,
        });
      }
      try {
        player.playSound("random.explode", { pitch: 0.55, volume: 1.0 });
        player.playSound("random.anvil_land", { pitch: 0.65, volume: 0.9 });
      } catch {
        // 無視
      }
      const targets = dim.getEntities({ location: center, maxDistance: 6.0 });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        const dx = target.location.x - center.x;
        const dz = target.location.z - center.z;
        const dist = Math.hypot(dx, dz) || 1;
        applySkillHit(player, target, leap.damage, EntityDamageCause.magic, undefined, undefined, 52);
        safeKnockback(target, (dx / dist) * 1.6, (dz / dist) * 1.6, 0.75);
      }
      continue;
    }

    if (leap.kind === "marikas_hammer") {
      safeSpawnParticle(dim, "elden:golden_wave", { x: center.x, y: center.y + 0.45, z: center.z });
      safeSpawnParticle(dim, "elden:shockwave_dust", { x: center.x, y: center.y + 0.35, z: center.z });
      for (let k = 0; k < 8; k++) {
        const angle = (Math.PI * 2 * k) / 8;
        safeSpawnParticle(dim, "elden:golden_wave", {
          x: center.x + Math.cos(angle) * 4.5,
          y: center.y + 0.4,
          z: center.z + Math.sin(angle) * 4.5,
        });
      }
      try {
        player.playSound("beacon.activate", { pitch: 1.15, volume: 1.0 });
        player.playSound("random.explode", { pitch: 0.75, volume: 0.95 });
      } catch {
        // 無視
      }
      const targets = dim.getEntities({ location: center, maxDistance: 7.5 });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        const dx = target.location.x - center.x;
        const dz = target.location.z - center.z;
        const dist = Math.hypot(dx, dz) || 1;
        applySkillHit(player, target, leap.damage, EntityDamageCause.magic, undefined, undefined, 38);
        safeKnockback(target, (dx / dist) * 1.35, (dz / dist) * 1.35, 0.65);
      }
      continue;
    }

    if (leap.kind === "royal_greatsword") {
      safeSpawnParticle(dim, "elden:slash_arc_frost", { x: center.x, y: center.y + 0.8, z: center.z });
      safeSpawnParticle(dim, "elden:shockwave_dust", { x: center.x, y: center.y + 0.35, z: center.z });
      try {
        player.playSound("random.explode", { pitch: 0.8, volume: 0.85 });
      } catch {
        // 無視
      }
      const slamDmg = Math.max(4, Math.round(leap.damage * 0.6));
      const targets = dim.getEntities({ location: center, maxDistance: 4.5 });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        applySkillHit(
          player,
          target,
          slamDmg,
          EntityDamageCause.magic,
          { type: "frostbite", amount: 25 },
          leap.armorBonus,
          28,
          leap.talismanBonus
        );
      }

      // 0.4秒(8 tick)後に冷気大爆発
      const burstCenter = { ...center };
      const burstDim = dim;
      system.runTimeout(() => {
        if (!player.isValid) return;
        safeSpawnParticle(burstDim, "elden:frost_burst", { x: burstCenter.x, y: burstCenter.y + 0.9, z: burstCenter.z });
        safeSpawnParticle(burstDim, "elden:slash_arc_frost", { x: burstCenter.x, y: burstCenter.y + 0.9, z: burstCenter.z });
        for (let k = 0; k < 6; k++) {
          const angle = (Math.PI * 2 * k) / 6;
          safeSpawnParticle(burstDim, "elden:frost_burst", {
            x: burstCenter.x + Math.cos(angle) * 3.2,
            y: burstCenter.y + 0.6,
            z: burstCenter.z + Math.sin(angle) * 3.2,
          });
        }
        try {
          burstDim.playSound("random.glass", burstCenter, { pitch: 0.85, volume: 1.0 });
          burstDim.playSound("random.explode", burstCenter, { pitch: 0.75, volume: 0.9 });
        } catch {
          // 無視
        }
        const burstDmg = Math.max(4, Math.round(leap.damage * 0.65));
        try {
          const burstTargets = burstDim.getEntities({ location: burstCenter, maxDistance: 5.5 });
          for (const target of burstTargets) {
            if (!isValidCombatTarget(target, player)) continue;
            const dx = target.location.x - burstCenter.x;
            const dz = target.location.z - burstCenter.z;
            const dist = Math.hypot(dx, dz) || 1;
            applySkillHit(
              player,
              target,
              burstDmg,
              EntityDamageCause.magic,
              leap.weapon?.skillStatus ?? { type: "frostbite", amount: 60 },
              leap.armorBonus,
              24,
              leap.talismanBonus
            );
            safeKnockback(target, (dx / dist) * 1.15, (dz / dist) * 1.15, 0.5);
          }
        } catch {
          // 無視
        }
      }, 8);
      continue;
    }

    if (leap.kind === "vykes_war_spear") {
      const impact: Vector3 = {
        x: center.x + leap.horiz.x * 1.5,
        y: center.y + 0.35,
        z: center.z + leap.horiz.z * 1.5,
      };
      safeSpawnParticle(dim, "elden:frenzied_flame", { x: impact.x, y: impact.y + 0.5, z: impact.z });
      safeSpawnParticle(dim, "elden:shockwave_dust", impact);
      for (let k = 0; k < 6; k++) {
        const angle = (Math.PI * 2 * k) / 6;
        safeSpawnParticle(dim, "elden:frenzied_flame", {
          x: impact.x + Math.cos(angle) * 2.8,
          y: impact.y + 0.4,
          z: impact.z + Math.sin(angle) * 2.8,
        });
      }
      try {
        player.playSound("mob.blaze.shoot", { pitch: 0.85, volume: 1.0 });
        player.playSound("random.explode", { pitch: 0.8, volume: 0.95 });
      } catch {
        // 無視
      }
      const targets = dim.getEntities({ location: impact, maxDistance: 5.0 });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        const dx = target.location.x - impact.x;
        const dz = target.location.z - impact.z;
        const dist = Math.hypot(dx, dz) || 1;
        if (applySkillHit(player, target, leap.damage, EntityDamageCause.fire, undefined, undefined, 32)) {
          safeKnockback(target, (dx / dist) * 1.2, (dz / dist) * 1.2, 0.55);
          try {
            target.setOnFire(4, true);
          } catch {
            // 無視
          }
        }
      }
      continue;
    }

    // 断胴の大鉈 (獅子斬り)
    safeSpawnParticle(dim, "elden:shockwave_dust", {
      x: center.x,
      y: center.y + 0.35,
      z: center.z,
    });
    safeSpawnParticle(dim, "elden:gravity_wave", {
      x: center.x,
      y: center.y + 0.45,
      z: center.z,
    });
    try {
      player.playSound("random.explode", { pitch: 0.75, volume: 0.95 });
    } catch {
      // 無視
    }

    const targets = dim.getEntities({
      location: center,
      maxDistance: 5.0,
    });
    for (const target of targets) {
      if (!isValidCombatTarget(target, player)) continue;
      const dx = target.location.x - center.x;
      const dz = target.location.z - center.z;
      const dist = Math.hypot(dx, dz) || 1;
      applySkillHit(player, target, leap.damage, EntityDamageCause.magic, undefined, undefined, 36);
      safeKnockback(target, (dx / dist) * 1.4, (dz / dist) * 1.4, 0.65);
    }
  }
}

function tickGoldenWaves(): void {
  for (let i = activeGoldenWaves.length - 1; i >= 0; i--) {
    const wave = activeGoldenWaves[i];
    if (wave.step >= wave.maxSteps) {
      activeGoldenWaves.splice(i, 1);
      continue;
    }

    const owner = world.getAllPlayers().find((p) => p.id === wave.ownerId);
    if (!owner || !owner.isValid) {
      activeGoldenWaves.splice(i, 1);
      continue;
    }

    let dim: Dimension;
    try {
      dim = world.getDimension(wave.dimensionId);
    } catch {
      activeGoldenWaves.splice(i, 1);
      continue;
    }

    wave.step += 1;
    const dist = wave.step * 4.0;
    // 横幅最大12m（半径6m）の扇状前進ライン
    const halfWidth = Math.min(6.0, 2.5 + wave.step * 0.75);
    const centerPos: Vector3 = {
      x: wave.origin.x + wave.horizDir.x * dist,
      y: wave.origin.y,
      z: wave.origin.z + wave.horizDir.z * dist,
    };
    const rightX = -wave.horizDir.z;
    const rightZ = wave.horizDir.x;

    const lineStart: Vector3 = {
      x: centerPos.x - rightX * halfWidth,
      y: centerPos.y,
      z: centerPos.z - rightZ * halfWidth,
    };
    const lineEnd: Vector3 = {
      x: centerPos.x + rightX * halfWidth,
      y: centerPos.y,
      z: centerPos.z + rightZ * halfWidth,
    };

    for (let k = -2; k <= 2; k++) {
      const offset = (k / 2) * halfWidth;
      safeSpawnParticle(dim, "elden:golden_wave", {
        x: centerPos.x + rightX * offset,
        y: centerPos.y,
        z: centerPos.z + rightZ * offset,
      });
    }

    try {
      const candidates = dim.getEntities({
        location: centerPos,
        maxDistance: halfWidth + 3.0,
      });
      for (const target of candidates) {
        if (wave.hitIds.has(target.id) || !isValidCombatTarget(target, owner)) continue;
        const targetCenter = getEntityCenter(target);
        const segDist = distancePointToSegment(
          { x: targetCenter.x, y: centerPos.y, z: targetCenter.z },
          lineStart,
          lineEnd
        );
        if (segDist <= 2.4 && Math.abs(target.location.y - centerPos.y) <= 3.0) {
          wave.hitIds.add(target.id);
          if (applySkillHit(owner, target, wave.damage, EntityDamageCause.magic, undefined, undefined, 22)) {
            safeKnockback(target, wave.horizDir.x * 0.85, wave.horizDir.z * 0.85, 0.35);
          }
        }
      }
    } catch {
      activeGoldenWaves.splice(i, 1);
    }
  }
}

function tickDestinedDeathSpheres(now: number): void {
  for (let i = activeDestinedSpheres.length - 1; i >= 0; i--) {
    const sphere = activeDestinedSpheres[i];
    if (now > sphere.endTick) {
      activeDestinedSpheres.splice(i, 1);
      continue;
    }

    let dim: Dimension;
    try {
      dim = world.getDimension(sphere.dimensionId);
    } catch {
      activeDestinedSpheres.splice(i, 1);
      continue;
    }

    const owner = world.getAllPlayers().find((p) => p.id === sphere.ownerId);
    if (!owner || !owner.isValid) {
      activeDestinedSpheres.splice(i, 1);
      continue;
    }

    safeSpawnParticle(dim, "elden:slash_arc_destined", {
      x: sphere.center.x + (Math.random() - 0.5) * 1.8,
      y: sphere.center.y + (Math.random() - 0.5) * 1.2,
      z: sphere.center.z + (Math.random() - 0.5) * 1.8,
    });
    safeSpawnParticle(dim, "elden:destined_death", sphere.center);

    if (now - sphere.lastHitTick < 8) continue;
    sphere.lastHitTick = now;

    try {
      owner.playSound("item.trident.riptide_2", { pitch: 0.9, volume: 0.75 });
      const targets = dim.getEntities({
        location: sphere.center,
        maxDistance: 4.2,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, owner)) continue;
        applySkillHit(
          owner,
          target,
          sphere.damage,
          EntityDamageCause.magic,
          sphere.status,
          sphere.armorBonus,
          7,
          sphere.talismanBonus
        );
      }
    } catch {
      // 無視
    }
  }
}

function tickCarianSpins(now: number): void {
  for (let i = activeCarianSpins.length - 1; i >= 0; i--) {
    const spin = activeCarianSpins[i];
    if (now > spin.endTick) {
      activeCarianSpins.splice(i, 1);
      continue;
    }

    const player = world.getAllPlayers().find((p) => p.id === spin.playerId);
    if (!player || !player.isValid) {
      activeCarianSpins.splice(i, 1);
      continue;
    }

    spin.angleStep += 1;
    const center: Vector3 = { x: player.location.x, y: player.location.y + 1.0, z: player.location.z };
    const baseAngle = spin.angleStep * 0.9;
    for (let k = 0; k < 3; k++) {
      const a = baseAngle + (Math.PI * 2 * k) / 3;
      const pos: Vector3 = {
        x: center.x + Math.cos(a) * 2.6,
        y: center.y,
        z: center.z + Math.sin(a) * 2.6,
      };
      safeSpawnParticle(player.dimension, "elden:glintstone_beam", pos);
      if (k === 0) {
        safeSpawnParticle(player.dimension, "elden:slash_arc_cyan", pos);
      }
    }

    if (now - spin.lastHitTick < 8) continue;
    spin.lastHitTick = now;

    try {
      player.playSound("item.trident.riptide_2", { pitch: 1.5, volume: 0.6 });
      const targets = player.dimension.getEntities({
        location: center,
        maxDistance: 3.5,
      });
      for (const target of targets) {
        if (!isValidCombatTarget(target, player)) continue;
        applySkillHit(player, target, spin.pulseDamage, EntityDamageCause.magic, undefined, undefined, 6);
      }
    } catch {
      // 無視
    }
  }
}

export function tickWeaponEffects(): void {
  const now = system.currentTick;
  tickCometAzurBeams(now);
  tickCarianSpins(now);
  tickGlintstoneBolts();
  tickRotFogZones(now);
  tickGreataxeLeaps(now);
  tickGoldenWaves();
  tickDestinedDeathSpheres(now);
}
