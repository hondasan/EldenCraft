import { Dimension, Entity, EntityDamageCause, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { isPlayerInvulnerable } from "../core/dodge.ts";
import { applyStatusBuildup } from "../core/statusEffects.ts";

const skillCooldownUntil = new Map<string, number>();
const dodgeNoticeCooldown = new Map<string, number>();

function isEntityAlive(entity: Entity): boolean {
  if (!entity.isValid) return false;
  try {
    const hp = entity.getComponent("minecraft:health");
    return hp ? hp.currentValue > 0 : true;
  } catch {
    return false;
  }
}

function normalizeXZ(dx: number, dz: number): { x: number; z: number } {
  const len = Math.hypot(dx, dz);
  if (len < 0.0001) return { x: 1, z: 0 };
  return { x: dx / len, z: dz / len };
}

function notifyDodgeSuccess(player: Player): void {
  const now = system.currentTick;
  if (now < (dodgeNoticeCooldown.get(player.id) ?? 0)) return;
  dodgeNoticeCooldown.set(player.id, now + 10);
  try {
    player.playSound("random.orb", { pitch: 1.85, volume: 0.55 });
    player.onScreenDisplay.setActionBar("§b§l✦ 回避成功！ ✦");
  } catch {
    // 無視
  }
}

function tryDamagePlayer(
  player: Player,
  amount: number,
  cause: EntityDamageCause,
  attacker: Entity
): boolean {
  if (!isEntityAlive(player)) return false;
  if (isPlayerInvulnerable(player)) {
    notifyDodgeSuccess(player);
    return false;
  }
  try {
    return player.applyDamage(amount, { cause, damagingEntity: attacker });
  } catch {
    return false;
  }
}

function getNearbyAlivePlayers(dimension: Dimension, center: Vector3, maxDistance: number): Player[] {
  try {
    const entities = dimension.getEntities({
      type: "minecraft:player",
      location: center,
      maxDistance,
    });
    return entities.filter((e): e is Player => e instanceof Player && isEntityAlive(e));
  } catch {
    return [];
  }
}

function safeParticle(dimension: Dimension, id: string, location: Vector3): void {
  try {
    dimension.spawnParticle(id, location);
  } catch {
    // 未ロードチャンク等は無視
  }
}

function safeSound(dimension: Dimension, id: string, location: Vector3, pitch: number, volume: number): void {
  try {
    dimension.playSound(id, location, { pitch, volume });
  } catch {
    // 無視
  }
}

function performBanishedKnightStorm(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 4.5);
  if (nearby.length === 0) return;

  skillCooldownUntil.set(mob.id, now + 95);
  const center = { x: mob.location.x, y: mob.location.y + 0.9, z: mob.location.z };
  safeSound(mob.dimension, "mob.enderdragon.flap", center, 1.35, 1.0);
  safeParticle(mob.dimension, "elden:dodge_trail", center);

  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI * 2 * i) / 4;
    safeParticle(mob.dimension, "elden:dodge_trail", {
      x: center.x + Math.cos(angle) * 2.2,
      y: center.y,
      z: center.z + Math.sin(angle) * 2.2,
    });
  }

  for (const player of nearby) {
    if (!tryDamagePlayer(player, 5, EntityDamageCause.entityAttack, mob)) continue;
    const dir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
    try {
      player.applyKnockback({ x: dir.x * 1.35, z: dir.z * 1.35 }, 0.36);
    } catch {
      // 無視
    }
  }
}

function performOmenkillerBreath(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 6.0);
  if (nearby.length === 0) return;

  let closest = nearby[0];
  let bestDistSq = Infinity;
  for (const p of nearby) {
    const dx = p.location.x - mob.location.x;
    const dz = p.location.z - mob.location.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      closest = p;
    }
  }

  skillCooldownUntil.set(mob.id, now + 115);
  const dir = normalizeXZ(closest.location.x - mob.location.x, closest.location.z - mob.location.z);
  safeSound(mob.dimension, "mob.blaze.shoot", mob.location, 0.9, 1.0);

  for (let step = 1; step <= 6; step++) {
    safeParticle(mob.dimension, "minecraft:flame_particle", {
      x: mob.location.x + dir.x * step,
      y: mob.location.y + 1.25,
      z: mob.location.z + dir.z * step,
    });
  }

  for (const player of nearby) {
    const dx = player.location.x - mob.location.x;
    const dz = player.location.z - mob.location.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 6.0) continue;

    const toPlayer = normalizeXZ(dx, dz);
    const dot = toPlayer.x * dir.x + toPlayer.z * dir.z;
    // 前方コーン内、または至近距離に命中
    if (dot < 0.55 && dist > 1.8) continue;

    if (!tryDamagePlayer(player, 6, EntityDamageCause.fire, mob)) continue;
    try {
      player.setOnFire(3, true);
      player.applyKnockback({ x: dir.x * 0.45, z: dir.z * 0.45 }, 0.14);
    } catch {
      // 無視
    }
  }
}

function performCleanrotSporeWave(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 4.0);
  if (nearby.length === 0) return;

  skillCooldownUntil.set(mob.id, now + 110);
  const center = { x: mob.location.x, y: mob.location.y + 1.0, z: mob.location.z };
  safeSound(mob.dimension, "mob.witch.ambient", center, 0.85, 0.95);
  safeParticle(mob.dimension, "elden:rot_spore", center);

  for (let i = 0; i < 3; i++) {
    const angle = (Math.PI * 2 * i) / 3;
    safeParticle(mob.dimension, "elden:rot_spore", {
      x: center.x + Math.cos(angle) * 2.0,
      y: center.y,
      z: center.z + Math.sin(angle) * 2.0,
    });
  }

  for (const player of nearby) {
    if (!tryDamagePlayer(player, 3, EntityDamageCause.magic, mob)) continue;
    applyStatusBuildup(player, "scarlet_rot", 34, mob);
  }
}

/**
 * 雑魚モブ 3 種の固有スキル AI を処理する（10 tick 毎呼び出し想定）。
 */
export function tickMinionAI(): void {
  const now = system.currentTick;
  const processed = new Map<string, Entity>();

  for (const player of world.getAllPlayers()) {
    if (!isEntityAlive(player)) continue;
    try {
      const minions = player.dimension.getEntities({
        families: ["elden_minion"],
        location: player.location,
        maxDistance: 28,
      });
      for (const mob of minions) {
        if (!processed.has(mob.id) && isEntityAlive(mob)) {
          processed.set(mob.id, mob);
        }
      }
    } catch {
      // 無視
    }
  }

  for (const mob of processed.values()) {
    const cdUntil = skillCooldownUntil.get(mob.id) ?? 0;
    if (now < cdUntil) continue;

    switch (mob.typeId) {
      case "elden:banished_knight":
        performBanishedKnightStorm(mob, now);
        break;
      case "elden:omenkiller":
        performOmenkillerBreath(mob, now);
        break;
      case "elden:cleanrot_knight":
        performCleanrotSporeWave(mob, now);
        break;
    }
  }

  if (now % 200 === 0) {
    for (const [id, until] of skillCooldownUntil.entries()) {
      if (now > until + 400) {
        skillCooldownUntil.delete(id);
      }
    }
  }
}

/**
 * 雑魚モブの通常攻撃ヒット時に固有の状態異常を付与する。
 */
export function handleMinionHitPlayer(attacker: Entity, target: Entity): void {
  if (!attacker.isValid || !target.isValid) return;
  if (attacker.typeId !== "elden:cleanrot_knight") return;

  if (target instanceof Player && isPlayerInvulnerable(target)) {
    notifyDodgeSuccess(target);
    return;
  }
  applyStatusBuildup(target, "scarlet_rot", 28, attacker);
}

/**
 * 雑魚モブ死亡時に ELDEN_MOBS の rareDrop に基づいて確率ドロップをスポーンする。
 */
export function handleMinionDeathDrop(deadEntity: Entity): void {
  const def = ELDEN_MOBS[deadEntity.typeId];
  if (!def || def.isBoss || !def.rareDrop) return;
  if (Math.random() >= def.rareDrop.chance) return;

  try {
    deadEntity.dimension.spawnItem(new ItemStack(def.rareDrop.itemId, 1), {
      x: deadEntity.location.x,
      y: deadEntity.location.y + 0.4,
      z: deadEntity.location.z,
    });
    safeSound(deadEntity.dimension, "random.orb", deadEntity.location, 1.5, 0.9);
  } catch {
    // 無視
  }
}
