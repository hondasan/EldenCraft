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
import { INCANTATIONS, IncantationId } from "../../definitions/incantations.ts";
import { getUpgradeDamageMultiplier } from "../../definitions/items.ts";
import { getEquippedArmorBonus } from "./armor.ts";
import { applyPoiseDamage } from "./critical.ts";
import { getEffectivePlayerStats } from "./stats.ts";
import { applyStatusBuildup, getDamageTakenMultiplier } from "./statusEffects.ts";
import {
  addLearnedIncantation,
  getLearnedIncantations,
  getSelectedIncantation,
  setSelectedIncantation,
} from "./storage.ts";
import { getEquippedTalismanBonus } from "./talismans.ts";
import { getWeaponUpgradeLevel } from "./upgrade.ts";

const TICKS_PER_SEC = 20;
const SWITCH_DEBOUNCE_TICKS = 6;

const incantationCooldownUntil = new Map<string, number>();
const switchCooldownUntil = new Map<string, number>();

interface BlackFlameProjectileState {
  ownerId: string;
  dimensionId: string;
  pos: Vector3;
  dir: Vector3;
  remainingSteps: number;
  damage: number;
}

interface BlackFlameBurnState {
  entityId: string;
  ownerId: string;
  endTick: number;
  lastBurnTick: number;
}

interface DiscusProjectileState {
  ownerId: string;
  dimensionId: string;
  pos: Vector3;
  dir: Vector3;
  phase: "out" | "return";
  stepsLeft: number;
  damage: number;
  outboundHitIds: Set<string>;
  returnHitIds: Set<string>;
}

const activeBlackFlames: BlackFlameProjectileState[] = [];
const activeBlackFlameBurns: BlackFlameBurnState[] = [];
const activeDiscuses: DiscusProjectileState[] = [];

function normalize3(v: Vector3): Vector3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function normalizeXZ(v: Vector3): { x: number; z: number } {
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}

function getEntityCenter(entity: Entity): Vector3 {
  return {
    x: entity.location.x,
    y: entity.location.y + 0.95,
    z: entity.location.z,
  };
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

function safeParticle(dimension: Dimension, id: string, loc: Vector3): void {
  try {
    dimension.spawnParticle(id, loc);
  } catch {
    // 無視
  }
}

function safeSound(
  dimension: Dimension,
  id: string,
  loc: Vector3,
  pitch: number,
  volume: number
): void {
  try {
    dimension.playSound(id, loc, { pitch, volume });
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
    safeParticle(dimension, particleId, {
      x: start.x + dir.x * dist,
      y: start.y + dir.y * dist,
      z: start.z + dir.z * dist,
    });
  }
}

function isValidIncantationTarget(entity: Entity, caster?: Player): boolean {
  if (!entity || !entity.isValid) return false;
  if (caster && entity.id === caster.id) return false;
  // プレイヤー間FF禁止・友好霊体・トレント・NPC除外
  if (entity instanceof Player || entity.typeId === "minecraft:player") return false;
  if (
    entity.typeId.startsWith("elden:spirit_") ||
    entity.typeId === "elden:torrent" ||
    entity.typeId.startsWith("elden:npc_") ||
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

function consumeOneMatchedItem(player: Player, itemStack: ItemStack): void {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;

  const slot = player.selectedSlotIndex;
  const held = inv.getItem(slot);
  if (held && held.typeId === itemStack.typeId) {
    if (held.amount > 1) {
      held.amount -= 1;
      inv.setItem(slot, held);
    } else {
      inv.setItem(slot, undefined);
    }
    return;
  }

  for (let i = 0; i < inv.size; i++) {
    const cur = inv.getItem(i);
    if (!cur || cur.typeId !== itemStack.typeId) continue;
    if (cur.amount > 1) {
      cur.amount -= 1;
      inv.setItem(i, cur);
    } else {
      inv.setItem(i, undefined);
    }
    return;
  }
}

function getHeldUpgradeMultiplier(player: Player): number {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    const held = inv?.getItem(player.selectedSlotIndex);
    return getUpgradeDamageMultiplier(getWeaponUpgradeLevel(held));
  } catch {
    return 1.0;
  }
}

function computeIncantationPower(player: Player, basePower: number): number {
  const stats = getEffectivePlayerStats(player);
  const armor = getEquippedArmorBonus(player);
  const talisman = getEquippedTalismanBonus(player);
  const upgradeMult = getHeldUpgradeMultiplier(player);
  const intScaling = 1 + Math.max(0, stats.int - 10) * 0.045;
  return basePower * intScaling * talisman.incantationMagicMult * armor.magicMult * upgradeMult;
}

function dealIncantationDamage(
  target: Entity,
  baseDamage: number,
  caster?: Player,
  cause: EntityDamageCause = EntityDamageCause.magic,
  poiseDamage = 0
): boolean {
  if (!isValidIncantationTarget(target, caster)) return false;
  const dmg = Math.max(1, Math.round(baseDamage * getDamageTakenMultiplier(target)));
  try {
    target.applyDamage(dmg, {
      cause,
      damagingEntity: caster,
    });
    if (poiseDamage > 0) {
      applyPoiseDamage(target, poiseDamage, caster);
    }
    return true;
  } catch {
    return false;
  }
}

function registerBlackFlameBurn(target: Entity, ownerId: string): void {
  const now = system.currentTick;
  const existing = activeBlackFlameBurns.find((b) => b.entityId === target.id);
  if (existing) {
    existing.endTick = now + 80;
    existing.ownerId = ownerId;
    return;
  }
  activeBlackFlameBurns.push({
    entityId: target.id,
    ownerId,
    endTick: now + 80,
    lastBurnTick: now,
  });
}

function detonateBlackFlame(
  dimension: Dimension,
  center: Vector3,
  damage: number,
  owner?: Player,
  ownerId = ""
): void {
  safeParticle(dimension, "elden:black_flame", center);
  safeParticle(dimension, "elden:shockwave_dust", center);
  safeSound(dimension, "mob.ghast.fireball", center, 0.75, 0.85);

  let entities: Entity[] = [];
  try {
    entities = dimension.getEntities({ location: center, maxDistance: 3.0 });
  } catch {
    return;
  }

  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, owner)) continue;
    if (dealIncantationDamage(ent, damage, owner, EntityDamageCause.magic, 14)) {
      registerBlackFlameBurn(ent, owner?.id ?? ownerId);
    }
  }
}

function castLightningSpear(player: Player, power: number): void {
  const start = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const range = 24;
  const end = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };
  const mid = {
    x: start.x + dir.x * (range * 0.5),
    y: start.y + dir.y * (range * 0.5),
    z: start.z + dir.z * (range * 0.5),
  };

  safeParticle(player.dimension, "elden:golden_wave", start);
  spawnParticleLine(player.dimension, "elden:lightning_spear", start, dir, range, 1.25);
  safeSound(player.dimension, "ambient.weather.thunder", start, 1.65, 0.75);
  safeSound(player.dimension, "random.explode", start, 1.8, 0.45);

  const entities = player.dimension.getEntities({ location: mid, maxDistance: 14 });
  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(ent), start, end);
    if (dist <= 1.75) {
      if (dealIncantationDamage(ent, power, player, EntityDamageCause.lightning, 16)) {
        safeParticle(player.dimension, "elden:lightning_spear", getEntityCenter(ent));
      }
    }
  }
}

function castBlessingOfErdtree(player: Player, power: number): void {
  const healAmount = Math.max(10, Math.round(power * 0.85));
  const regenTicks = 20 * 12;

  const allies: Entity[] = [];
  const seen = new Set<string>();

  try {
    for (const p of player.dimension.getPlayers({ location: player.location, maxDistance: 10 })) {
      if (p.isValid && !seen.has(p.id)) {
        seen.add(p.id);
        allies.push(p);
      }
    }
    for (const ent of player.dimension.getEntities({ location: player.location, maxDistance: 10 })) {
      if (ent.isValid && ent.typeId.startsWith("elden:spirit_") && !seen.has(ent.id)) {
        seen.add(ent.id);
        allies.push(ent);
      }
    }
  } catch {
    // 無視
  }

  for (const ally of allies) {
    try {
      const hp = ally.getComponent("minecraft:health");
      if (hp) {
        hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + healAmount));
      }
      ally.addEffect("regeneration", regenTicks, { amplifier: 1, showParticles: false });
      safeParticle(ally.dimension, "elden:grace_aura", {
        x: ally.location.x,
        y: ally.location.y + 1.0,
        z: ally.location.z,
      });
      safeParticle(ally.dimension, "elden:golden_wave", {
        x: ally.location.x,
        y: ally.location.y + 0.4,
        z: ally.location.z,
      });
      if (ally instanceof Player && ally.id !== player.id) {
        ally.sendMessage(`§6[黄金樹の恵み] §r§e${player.name} の祈祷でHPが回復し、再生が付与された！`);
      }
    } catch {
      // 無視
    }
  }

  safeSound(player.dimension, "random.levelup", player.location, 1.15, 0.9);
  safeSound(player.dimension, "block.beacon.activate", player.location, 1.3, 0.7);
  player.sendMessage(`§6§l[黄金樹の恵み] §r§e周囲の味方(${allies.length}体)のHPを大きく回復した！`);
}

function castBlackFlame(player: Player, power: number): void {
  const start = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const pos = {
    x: start.x + dir.x * 1.1,
    y: start.y + dir.y * 1.1,
    z: start.z + dir.z * 1.1,
  };

  safeParticle(player.dimension, "elden:black_flame", pos);
  safeSound(player.dimension, "mob.ghast.fireball", start, 0.7, 0.9);

  activeBlackFlames.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    pos,
    dir,
    remainingSteps: 5, // 5 * 3.6m = 18m
    damage: power,
  });
}

function castRotBreathWave(
  player: Player,
  damage: number,
  rotAmount: number
): void {
  if (!player.isValid) return;
  const start = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const horiz = normalizeXZ(dir);
  const range = 10;
  const cosHalfAngle = Math.cos(Math.PI / 5); // 約36度（前方扇状72度）

  const fanAngles = [-0.52, -0.26, 0, 0.26, 0.52];
  for (const angle of fanAngles) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rayDir = normalize3({
      x: horiz.x * cos - horiz.z * sin,
      y: dir.y * 0.5,
      z: horiz.x * sin + horiz.z * cos,
    });
    spawnParticleLine(player.dimension, "elden:rot_spore", start, rayDir, range, 1.4);
  }
  safeParticle(player.dimension, "elden:rot_blossom", {
    x: start.x + dir.x * 3.0,
    y: start.y + dir.y * 3.0,
    z: start.z + dir.z * 3.0,
  });

  const entities = player.dimension.getEntities({ location: start, maxDistance: range + 1 });
  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, player)) continue;
    const center = getEntityCenter(ent);
    const toEnt = {
      x: center.x - start.x,
      y: center.y - start.y,
      z: center.z - start.z,
    };
    const dist = Math.hypot(toEnt.x, toEnt.y, toEnt.z);
    if (dist > range || dist < 0.2) continue;

    const dot =
      (toEnt.x / dist) * dir.x +
      (toEnt.y / dist) * dir.y +
      (toEnt.z / dist) * dir.z;
    if (dot >= cosHalfAngle || dist <= 2.2) {
      if (dealIncantationDamage(ent, damage, player, EntityDamageCause.magic, 10)) {
        applyStatusBuildup(ent, "scarlet_rot", rotAmount, player);
      }
    }
  }
}

function castRotBreath(player: Player, power: number): void {
  safeSound(player.dimension, "mob.enderdragon.growl", player.location, 1.15, 0.75);
  castRotBreathWave(player, power * 0.75, 55);
  system.runTimeout(() => {
    if (player.isValid) {
      castRotBreathWave(player, power * 0.55, 45);
    }
  }, 8);
}

function strikeRedLightningAt(
  dimension: Dimension,
  loc: Vector3,
  damage: number,
  caster: Player,
  hitCounts: Map<string, number>
): void {
  for (let h = 0; h <= 4; h++) {
    safeParticle(dimension, "elden:red_lightning", {
      x: loc.x,
      y: loc.y + h * 1.25,
      z: loc.z,
    });
  }
  safeParticle(dimension, "elden:shockwave_dust", { x: loc.x, y: loc.y + 0.2, z: loc.z });
  safeSound(dimension, "ambient.weather.thunder", loc, 0.85, 0.75);

  let entities: Entity[] = [];
  try {
    entities = dimension.getEntities({ location: loc, maxDistance: 3.3 });
  } catch {
    return;
  }

  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, caster)) continue;
    const count = hitCounts.get(ent.id) ?? 0;
    if (count >= 3) continue;
    if (dealIncantationDamage(ent, damage, caster, EntityDamageCause.lightning, 16)) {
      hitCounts.set(ent.id, count + 1);
    }
  }
}

function castAncientDragonsLightning(player: Player, power: number): void {
  const origin = { ...player.location };
  const dimension = player.dimension;
  const hitCounts = new Map<string, number>();

  const candidateEnemies = dimension
    .getEntities({ location: origin, maxDistance: 8.5 })
    .filter((e) => isValidIncantationTarget(e, player));

  const strikePoints: Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    if (i < candidateEnemies.length && i < 3) {
      const target = candidateEnemies[i];
      strikePoints.push({
        x: target.location.x + (Math.random() - 0.5) * 1.4,
        y: target.location.y,
        z: target.location.z + (Math.random() - 0.5) * 1.4,
      });
    } else {
      const angle = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.6;
      const radius = 2.5 + Math.random() * 5.5;
      strikePoints.push({
        x: origin.x + Math.cos(angle) * radius,
        y: origin.y,
        z: origin.z + Math.sin(angle) * radius,
      });
    }
  }

  const strikeDamage = power * 0.75;
  for (let i = 0; i < strikePoints.length; i++) {
    const delay = Math.floor(i / 2) * 5;
    const pt = strikePoints[i];
    if (delay === 0) {
      strikeRedLightningAt(dimension, pt, strikeDamage, player, hitCounts);
    } else {
      system.runTimeout(() => {
        if (player.isValid) {
          strikeRedLightningAt(dimension, pt, strikeDamage, player, hitCounts);
        }
      }, delay);
    }
  }
}

function castFrenziedBurst(player: Player, power: number): void {
  const start = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const range = 28;
  const end = {
    x: start.x + dir.x * range,
    y: start.y + dir.y * range,
    z: start.z + dir.z * range,
  };
  const mid = {
    x: start.x + dir.x * (range * 0.5),
    y: start.y + dir.y * (range * 0.5),
    z: start.z + dir.z * (range * 0.5),
  };

  spawnParticleLine(player.dimension, "elden:frenzied_flame", start, dir, range, 1.0);
  safeSound(player.dimension, "mob.blaze.shoot", start, 1.45, 0.95);
  safeSound(player.dimension, "random.explode", start, 1.5, 0.55);

  const entities = player.dimension.getEntities({ location: mid, maxDistance: 16 });
  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, player)) continue;
    const dist = distancePointToSegment(getEntityCenter(ent), start, end);
    if (dist <= 1.55) {
      if (dealIncantationDamage(ent, power * 1.15, player, EntityDamageCause.fire, 20)) {
        safeParticle(player.dimension, "elden:frenzied_flame", getEntityCenter(ent));
        try {
          ent.setOnFire(3, true);
        } catch {
          // 無視
        }
      }
    }
  }
}

function castDiscusOfLight(player: Player, power: number): void {
  const start = player.getHeadLocation();
  const dir = normalize3(player.getViewDirection());
  const pos = {
    x: start.x + dir.x * 1.0,
    y: start.y + dir.y * 1.0,
    z: start.z + dir.z * 1.0,
  };

  safeParticle(player.dimension, "elden:golden_discus", pos);
  safeSound(player.dimension, "random.orb", start, 1.7, 0.85);
  safeSound(player.dimension, "mob.phantom.flap", start, 1.8, 0.65);

  activeDiscuses.push({
    ownerId: player.id,
    dimensionId: player.dimension.id,
    pos,
    dir,
    phase: "out",
    stepsLeft: 8, // 8 * 2.0m = 16m
    damage: power * 0.9,
    outboundHitIds: new Set<string>(),
    returnHitIds: new Set<string>(),
  });
}

function eruptFlamePillarAt(
  dimension: Dimension,
  loc: Vector3,
  damage: number,
  caster: Player,
  hitCounts: Map<string, number>
): void {
  for (let h = 0; h <= 3; h++) {
    safeParticle(dimension, "elden:blasphemous_flame", {
      x: loc.x,
      y: loc.y + h * 1.2,
      z: loc.z,
    });
  }
  safeParticle(dimension, "elden:frenzied_flame", { x: loc.x, y: loc.y + 0.5, z: loc.z });
  safeSound(dimension, "mob.ghast.fireball", loc, 0.6, 0.85);

  let entities: Entity[] = [];
  try {
    entities = dimension.getEntities({ location: loc, maxDistance: 2.8 });
  } catch {
    return;
  }

  for (const ent of entities) {
    if (!isValidIncantationTarget(ent, caster)) continue;
    const count = hitCounts.get(ent.id) ?? 0;
    if (count >= 3) continue;
    if (dealIncantationDamage(ent, damage, caster, EntityDamageCause.fire, 20)) {
      hitCounts.set(ent.id, count + 1);
      try {
        const dx = ent.location.x - caster.location.x;
        const dz = ent.location.z - caster.location.z;
        const len = Math.hypot(dx, dz) || 1;
        ent.applyKnockback({ x: (dx / len) * 0.45, z: (dz / len) * 0.45 }, 0.52);
        ent.setOnFire(3, true);
      } catch {
        // 無視
      }
    }
  }
}

function castBurnOFlame(player: Player, power: number): void {
  const origin = { ...player.location };
  const dimension = player.dimension;
  const hitCounts = new Map<string, number>();
  const pillarDamage = power * 0.85;

  safeSound(dimension, "random.explode", origin, 0.7, 0.85);

  const innerCount = 4;
  for (let i = 0; i < innerCount; i++) {
    const angle = (Math.PI * 2 * i) / innerCount + Math.random() * 0.4;
    const radius = 2.6 + Math.random() * 1.2;
    eruptFlamePillarAt(
      dimension,
      {
        x: origin.x + Math.cos(angle) * radius,
        y: origin.y,
        z: origin.z + Math.sin(angle) * radius,
      },
      pillarDamage,
      player,
      hitCounts
    );
  }

  system.runTimeout(() => {
    if (!player.isValid) return;
    const outerCount = 4;
    for (let i = 0; i < outerCount; i++) {
      const angle = (Math.PI * 2 * i) / outerCount + Math.PI / 4 + Math.random() * 0.4;
      const radius = 4.6 + Math.random() * 2.2;
      eruptFlamePillarAt(
        dimension,
        {
          x: origin.x + Math.cos(angle) * radius,
          y: origin.y,
          z: origin.z + Math.sin(angle) * radius,
        },
        pillarDamage,
        player,
        hitCounts
      );
    }
  }, 10);
}

export function handleIncantationSealUse(player: Player): void {
  if (!player || !player.isValid) return;

  const now = system.currentTick;
  const learned = getLearnedIncantations(player);
  const currentId = getSelectedIncantation(player);

  if (player.isSneaking) {
    if (now < (switchCooldownUntil.get(player.id) ?? 0)) return;
    switchCooldownUntil.set(player.id, now + SWITCH_DEBOUNCE_TICKS);

    const idx = learned.indexOf(currentId);
    const nextIdx = idx >= 0 ? (idx + 1) % learned.length : 0;
    const nextId = learned[nextIdx] as IncantationId;
    setSelectedIncantation(player, nextId);

    const nextDef = INCANTATIONS[nextId] ?? INCANTATIONS.lightning_spear;
    try {
      player.playSound("random.click", { pitch: 1.35, volume: 0.8 });
      player.onScreenDisplay.setActionBar(
        `§e祈祷切替: §6${nextDef.nameJa} §7(CD ${nextDef.cooldownSec}s)`
      );
    } catch {
      // 無視
    }
    return;
  }

  const cdRem = getIncantationCooldownRemainingSec(player);
  if (cdRem > 0) {
    try {
      player.playSound("random.click", { pitch: 0.6, volume: 0.7 });
      player.onScreenDisplay.setActionBar(`§c祈祷クールダウン中 (${cdRem}s)`);
    } catch {
      // 無視
    }
    return;
  }

  const incId = (INCANTATIONS[currentId as IncantationId] ? currentId : "lightning_spear") as IncantationId;
  const def = INCANTATIONS[incId];
  const cdTicks = Math.max(1, Math.round(def.cooldownSec * TICKS_PER_SEC));
  incantationCooldownUntil.set(player.id, now + cdTicks);

  const power = computeIncantationPower(player, def.basePower);

  switch (incId) {
    case "lightning_spear":
      castLightningSpear(player, power);
      break;
    case "blessing_of_erdtree":
      castBlessingOfErdtree(player, power);
      break;
    case "black_flame":
      castBlackFlame(player, power);
      break;
    case "rot_breath":
      castRotBreath(player, power);
      break;
    case "ancient_dragons_lightning":
      castAncientDragonsLightning(player, power);
      break;
    case "frenzied_burst":
      castFrenziedBurst(player, power);
      break;
    case "discus_of_light":
      castDiscusOfLight(player, power);
      break;
    case "burn_o_flame":
      castBurnOFlame(player, power);
      break;
  }
}

export function handleIncantationScrollUse(
  player: Player,
  itemStack: ItemStack,
  incantationId: string
): void {
  if (!player || !player.isValid) return;
  const def = INCANTATIONS[incantationId as IncantationId];
  if (!def) return;

  const added = addLearnedIncantation(player, def.id);
  if (!added) {
    try {
      player.playSound("random.click", { pitch: 0.9, volume: 0.7 });
    } catch {
      // 無視
    }
    player.sendMessage(`§7祈祷『${def.nameJa}』はすでに習得済みです。`);
    return;
  }

  consumeOneMatchedItem(player, itemStack);
  setSelectedIncantation(player, def.id);

  try {
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.dimension.spawnParticle("elden:golden_wave", {
      x: player.location.x,
      y: player.location.y + 0.5,
      z: player.location.z,
    });
    player.playSound("ui.toast.challenge_complete", { pitch: 1.15, volume: 0.9 });
  } catch {
    // 無視
  }

  player.sendMessage(
    `§6§l[祈祷習得] §r§e『${def.nameJa}』§7を習得し、現在の祈祷に選択しました！（聖印スニークで切替）`
  );
}

export function getIncantationCooldownRemainingSec(player: Player): number {
  const until = incantationCooldownUntil.get(player.id) ?? 0;
  const remaining = until - system.currentTick;
  return remaining > 0 ? Math.ceil((remaining / TICKS_PER_SEC) * 10) / 10 : 0;
}

export function getSelectedIncantationLabel(player: Player): string {
  const id = getSelectedIncantation(player) as IncantationId;
  return INCANTATIONS[id]?.nameJa ?? INCANTATIONS.lightning_spear.nameJa;
}

export function tickIncantationEffects(): void {
  const now = system.currentTick;
  const players = world.getAllPlayers();

  // 1. 黒炎弾プロジェクタイル (4 tick ごとに 3.6m 前進)
  for (let i = activeBlackFlames.length - 1; i >= 0; i--) {
    const proj = activeBlackFlames[i];
    if (proj.remainingSteps <= 0) {
      activeBlackFlames.splice(i, 1);
      continue;
    }

    let dim: Dimension;
    try {
      dim = world.getDimension(proj.dimensionId);
    } catch {
      activeBlackFlames.splice(i, 1);
      continue;
    }

    const owner = players.find((p) => p.id === proj.ownerId);
    const stepLen = 3.6;
    const nextPos = {
      x: proj.pos.x + proj.dir.x * stepLen,
      y: proj.pos.y + proj.dir.y * stepLen,
      z: proj.pos.z + proj.dir.z * stepLen,
    };

    safeParticle(dim, "elden:black_flame", nextPos);

    let hitSomething = false;
    let impactPoint = nextPos;
    try {
      const candidates = dim.getEntities({ location: nextPos, maxDistance: 3.2 });
      for (const ent of candidates) {
        if (!isValidIncantationTarget(ent, owner)) continue;
        const dist = distancePointToSegment(getEntityCenter(ent), proj.pos, nextPos);
        if (dist <= 1.65) {
          hitSomething = true;
          impactPoint = getEntityCenter(ent);
          break;
        }
      }
    } catch {
      activeBlackFlames.splice(i, 1);
      continue;
    }

    proj.pos = nextPos;
    proj.remainingSteps -= 1;

    if (hitSomething || proj.remainingSteps <= 0) {
      detonateBlackFlame(dim, impactPoint, proj.damage, owner, proj.ownerId);
      activeBlackFlames.splice(i, 1);
    }
  }

  // 2. 黒炎の割合スリップダメージ (20 tick ごとに発動)
  for (let i = activeBlackFlameBurns.length - 1; i >= 0; i--) {
    const burn = activeBlackFlameBurns[i];
    if (burn.endTick <= now) {
      activeBlackFlameBurns.splice(i, 1);
      continue;
    }

    let entity: Entity | undefined;
    try {
      entity = world.getEntity(burn.entityId);
    } catch {
      activeBlackFlameBurns.splice(i, 1);
      continue;
    }

    if (!entity || !entity.isValid) {
      activeBlackFlameBurns.splice(i, 1);
      continue;
    }

    if (now - burn.lastBurnTick >= 20) {
      burn.lastBurnTick = now;
      const owner = players.find((p) => p.id === burn.ownerId);
      try {
        const hp = entity.getComponent("minecraft:health");
        const maxHp = hp ? hp.effectiveMax : 20;
        const slipDmg = Math.max(2, Math.min(18, Math.round(maxHp * 0.02 + 2)));
        entity.applyDamage(slipDmg, {
          cause: EntityDamageCause.magic,
          damagingEntity: owner,
        });
        safeParticle(entity.dimension, "elden:black_flame", getEntityCenter(entity));
      } catch {
        activeBlackFlameBurns.splice(i, 1);
      }
    }
  }

  // 3. 光輪（往復ブーメラン：前方16m → 術者のもとへ帰還）
  for (let i = activeDiscuses.length - 1; i >= 0; i--) {
    const disc = activeDiscuses[i];
    let dim: Dimension;
    try {
      dim = world.getDimension(disc.dimensionId);
    } catch {
      activeDiscuses.splice(i, 1);
      continue;
    }

    const owner = players.find((p) => p.id === disc.ownerId);
    const stepLen = 2.0;

    if (disc.phase === "return") {
      if (!owner || !owner.isValid || owner.dimension.id !== disc.dimensionId) {
        activeDiscuses.splice(i, 1);
        continue;
      }
      const ownerCenter = {
        x: owner.location.x,
        y: owner.location.y + 1.1,
        z: owner.location.z,
      };
      const toOwner = {
        x: ownerCenter.x - disc.pos.x,
        y: ownerCenter.y - disc.pos.y,
        z: ownerCenter.z - disc.pos.z,
      };
      const distToOwner = Math.hypot(toOwner.x, toOwner.y, toOwner.z);
      if (distToOwner <= 1.85 || disc.stepsLeft <= 0) {
        safeParticle(dim, "elden:golden_discus", ownerCenter);
        activeDiscuses.splice(i, 1);
        continue;
      }
      disc.dir = normalize3(toOwner);
    }

    const nextPos = {
      x: disc.pos.x + disc.dir.x * stepLen,
      y: disc.pos.y + disc.dir.y * stepLen,
      z: disc.pos.z + disc.dir.z * stepLen,
    };

    safeParticle(dim, "elden:golden_discus", nextPos);

    const hitSet = disc.phase === "out" ? disc.outboundHitIds : disc.returnHitIds;
    try {
      const candidates = dim.getEntities({ location: nextPos, maxDistance: 3.0 });
      for (const ent of candidates) {
        if (!isValidIncantationTarget(ent, owner)) continue;
        if (hitSet.has(ent.id)) continue;
        const dist = distancePointToSegment(getEntityCenter(ent), disc.pos, nextPos);
        if (dist <= 1.85) {
          if (dealIncantationDamage(ent, disc.damage, owner, EntityDamageCause.magic, 10)) {
            hitSet.add(ent.id);
          }
        }
      }
    } catch {
      activeDiscuses.splice(i, 1);
      continue;
    }

    disc.pos = nextPos;
    disc.stepsLeft -= 1;

    if (disc.phase === "out" && disc.stepsLeft <= 0) {
      disc.phase = "return";
      disc.stepsLeft = 10;
    }
  }
}
