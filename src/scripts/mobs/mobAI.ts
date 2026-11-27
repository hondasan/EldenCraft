import { Dimension, Entity, EntityDamageCause, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { isPlayerInvulnerable } from "../core/dodge.ts";
import { applyDestinedDeathDebuff, applyStatusBuildup } from "../core/statusEffects.ts";

const skillCooldownUntil = new Map<string, number>();
const dodgeNoticeCooldown = new Map<string, number>();

interface MinionProjectile {
  attackerId: string;
  dimensionId: string;
  pos: Vector3;
  vel: Vector3;
  speed: number;
  damage: number;
  particle: string;
  secondaryParticle?: string;
  hitRadius: number;
  stepsRemaining: number;
  targetPlayerId?: string;
  homing: boolean;
  bleedAmount?: number;
  rotAmount?: number;
  fireSeconds?: number;
  destinedDeath?: boolean;
}

const activeProjectiles: MinionProjectile[] = [];
let projectileLoopScheduled = false;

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

function normalize3D(dx: number, dy: number, dz: number): Vector3 {
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.0001) return { x: 1, y: 0, z: 0 };
  return { x: dx / len, y: dy / len, z: dz / len };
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
  attacker?: Entity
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

function getClosestPlayer(players: Player[], origin: Vector3): { player: Player; dist: number } | null {
  let closest: Player | null = null;
  let bestDist = Infinity;
  for (const p of players) {
    const d = Math.hypot(
      p.location.x - origin.x,
      p.location.y - origin.y,
      p.location.z - origin.z
    );
    if (d < bestDist) {
      bestDist = d;
      closest = p;
    }
  }
  return closest ? { player: closest, dist: bestDist } : null;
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

function ensureProjectileLoop(): void {
  if (projectileLoopScheduled || activeProjectiles.length === 0) return;
  projectileLoopScheduled = true;
  system.runTimeout(() => {
    projectileLoopScheduled = false;
    stepMinionProjectiles();
  }, 3);
}

function stepMinionProjectiles(): void {
  for (let i = activeProjectiles.length - 1; i >= 0; i--) {
    const proj = activeProjectiles[i];
    if (proj.stepsRemaining <= 0) {
      activeProjectiles.splice(i, 1);
      continue;
    }
    proj.stepsRemaining -= 1;

    let dimension: Dimension;
    try {
      dimension = world.getDimension(proj.dimensionId);
    } catch {
      activeProjectiles.splice(i, 1);
      continue;
    }

    if (proj.homing && proj.targetPlayerId) {
      const target = world.getEntity(proj.targetPlayerId);
      if (target instanceof Player && isEntityAlive(target) && target.dimension.id === proj.dimensionId) {
        const desired = normalize3D(
          target.location.x - proj.pos.x,
          target.location.y + 1.0 - proj.pos.y,
          target.location.z - proj.pos.z
        );
        proj.vel = normalize3D(
          proj.vel.x * 0.72 + desired.x * 0.28,
          proj.vel.y * 0.72 + desired.y * 0.28,
          proj.vel.z * 0.72 + desired.z * 0.28
        );
      }
    }

    proj.pos = {
      x: proj.pos.x + proj.vel.x * proj.speed,
      y: proj.pos.y + proj.vel.y * proj.speed,
      z: proj.pos.z + proj.vel.z * proj.speed,
    };

    safeParticle(dimension, proj.particle, proj.pos);
    if (proj.secondaryParticle) {
      safeParticle(dimension, proj.secondaryParticle, proj.pos);
    }

    const hits = getNearbyAlivePlayers(dimension, proj.pos, proj.hitRadius);
    if (hits.length > 0) {
      const attacker = world.getEntity(proj.attackerId);
      const attackerEntity = attacker && attacker.isValid ? attacker : undefined;
      for (const player of hits) {
        if (!tryDamagePlayer(player, proj.damage, EntityDamageCause.magic, attackerEntity)) continue;
        if (proj.bleedAmount && proj.bleedAmount > 0) {
          applyStatusBuildup(player, "bleed", proj.bleedAmount, attackerEntity);
        }
        if (proj.rotAmount && proj.rotAmount > 0) {
          applyStatusBuildup(player, "scarlet_rot", proj.rotAmount, attackerEntity);
        }
        if (proj.fireSeconds && proj.fireSeconds > 0) {
          try {
            player.setOnFire(proj.fireSeconds, true);
          } catch {
            // 無視
          }
        }
        if (proj.destinedDeath) {
          applyDestinedDeathDebuff(player);
        }
      }
      safeSound(dimension, "random.glass", proj.pos, 1.3, 0.7);
      activeProjectiles.splice(i, 1);
    }
  }

  ensureProjectileLoop();
}

function performBanishedKnightStorm(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 4.5);
  if (nearby.length === 0) return;

  skillCooldownUntil.set(mob.id, now + 95);
  const center = { x: mob.location.x, y: mob.location.y + 0.9, z: mob.location.z };
  safeSound(mob.dimension, "mob.enderdragon.flap", center, 1.35, 1.0);
  safeParticle(mob.dimension, "elden:dodge_trail", center);
  safeParticle(mob.dimension, "elden:shockwave_dust", { x: center.x, y: mob.location.y + 0.25, z: center.z });

  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI * 2 * i) / 4;
    const px = center.x + Math.cos(angle) * 2.3;
    const pz = center.z + Math.sin(angle) * 2.3;
    safeParticle(mob.dimension, "elden:dodge_trail", { x: px, y: center.y, z: pz });
    safeParticle(mob.dimension, "elden:shockwave_dust", { x: px, y: mob.location.y + 0.25, z: pz });
  }

  for (const player of nearby) {
    if (!tryDamagePlayer(player, 5, EntityDamageCause.entityAttack, mob)) continue;
    const dir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
    try {
      player.applyKnockback({ x: dir.x * 1.4, z: dir.z * 1.4 }, 0.38);
    } catch {
      // 無視
    }
  }
}

function performOmenkillerBreath(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 6.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 115);
  const dir = normalizeXZ(closest.player.location.x - mob.location.x, closest.player.location.z - mob.location.z);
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

function performCrucibleTailSweep(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 4.5);
  if (nearby.length === 0) return;

  skillCooldownUntil.set(mob.id, now + 100);
  const center = { x: mob.location.x, y: mob.location.y + 0.4, z: mob.location.z };
  safeSound(mob.dimension, "mob.ravager.roar", center, 1.15, 0.9);
  safeSound(mob.dimension, "mob.player.attack.sweep", center, 0.75, 1.1);
  safeParticle(mob.dimension, "elden:shockwave_dust", center);

  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6;
    safeParticle(mob.dimension, "elden:shockwave_dust", {
      x: center.x + Math.cos(angle) * 2.8,
      y: center.y + 0.2,
      z: center.z + Math.sin(angle) * 2.8,
    });
  }

  for (const player of nearby) {
    if (!tryDamagePlayer(player, 7, EntityDamageCause.entityAttack, mob)) continue;
    const dir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
    try {
      player.applyKnockback({ x: dir.x * 2.05, z: dir.z * 2.05 }, 0.5);
    } catch {
      // 無視
    }
  }
}

function performAlbinauricCartwheel(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 9.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest || closest.dist < 1.2) return;

  skillCooldownUntil.set(mob.id, now + 80);
  const dir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  safeSound(mob.dimension, "mob.player.attack.sweep", mob.location, 1.5, 0.85);
  safeParticle(mob.dimension, "elden:dodge_trail", {
    x: mob.location.x,
    y: mob.location.y + 0.7,
    z: mob.location.z,
  });

  try {
    mob.applyKnockback({ x: dir.x * 1.55, z: dir.z * 1.55 }, 0.16);
  } catch {
    // 無視
  }

  const rushHits = getNearbyAlivePlayers(mob.dimension, mob.location, 3.2);
  for (const player of rushHits) {
    if (!tryDamagePlayer(player, 4, EntityDamageCause.entityAttack, mob)) continue;
    try {
      player.applyKnockback({ x: dir.x * 0.65, z: dir.z * 0.65 }, 0.18);
    } catch {
      // 無視
    }
  }
}

function performGodrickSoldierThrust(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 4.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 100);
  const dir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  safeSound(mob.dimension, "mob.player.attack.strong", mob.location, 1.0, 0.9);
  safeParticle(mob.dimension, "elden:shockwave_dust", {
    x: mob.location.x + dir.x * 1.4,
    y: mob.location.y + 0.5,
    z: mob.location.z + dir.z * 1.4,
  });

  try {
    mob.applyKnockback({ x: dir.x * 0.85, z: dir.z * 0.85 }, 0.12);
  } catch {
    // 無視
  }

  if (closest.dist <= 3.0 && tryDamagePlayer(closest.player, 4, EntityDamageCause.entityAttack, mob)) {
    try {
      closest.player.applyKnockback({ x: dir.x * 0.7, z: dir.z * 0.7 }, 0.2);
    } catch {
      // 無視
    }
  }
}

function performGlintstoneSorcererCast(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 20.0);
  const rangedTargets = nearby.filter((p) => {
    const d = Math.hypot(
      p.location.x - mob.location.x,
      p.location.y - mob.location.y,
      p.location.z - mob.location.z
    );
    return d >= 8.0 && d <= 20.0;
  });

  const picked = getClosestPlayer(rangedTargets, mob.location);
  if (!picked) return;

  skillCooldownUntil.set(mob.id, now + 85);
  const startPos: Vector3 = {
    x: mob.location.x,
    y: mob.location.y + 1.45,
    z: mob.location.z,
  };
  const dir = normalize3D(
    picked.player.location.x - startPos.x,
    picked.player.location.y + 1.0 - startPos.y,
    picked.player.location.z - startPos.z
  );

  safeSound(mob.dimension, "mob.evocation_illager.cast_spell", startPos, 1.35, 0.95);
  safeParticle(mob.dimension, "elden:glintstone_beam", startPos);

  activeProjectiles.push({
    attackerId: mob.id,
    dimensionId: mob.dimension.id,
    pos: startPos,
    vel: dir,
    speed: 1.45,
    damage: 6,
    particle: "elden:glintstone_beam",
    hitRadius: 1.4,
    stepsRemaining: 20,
    targetPlayerId: picked.player.id,
    homing: true,
  });
  ensureProjectileLoop();
}

function performBlackKnifeStrike(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 11.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 85);
  const startPos: Vector3 = {
    x: mob.location.x,
    y: mob.location.y + 1.25,
    z: mob.location.z,
  };
  const dashDir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  const boltDir = normalize3D(
    closest.player.location.x - startPos.x,
    closest.player.location.y + 1.0 - startPos.y,
    closest.player.location.z - startPos.z
  );

  try {
    mob.applyKnockback({ x: dashDir.x * 1.45, z: dashDir.z * 1.45 }, 0.16);
  } catch {
    // 無視
  }

  safeSound(mob.dimension, "mob.wither.shoot", startPos, 1.45, 0.85);
  safeParticle(mob.dimension, "elden:slash_arc_destined", {
    x: startPos.x + dashDir.x * 1.2,
    y: startPos.y,
    z: startPos.z + dashDir.z * 1.2,
  });

  activeProjectiles.push({
    attackerId: mob.id,
    dimensionId: mob.dimension.id,
    pos: startPos,
    vel: boltDir,
    speed: 1.8,
    damage: 7,
    particle: "elden:slash_arc_destined",
    secondaryParticle: "elden:destined_death",
    hitRadius: 1.65,
    stepsRemaining: 10,
    homing: false,
    bleedAmount: 26,
    destinedDeath: true,
  });
  ensureProjectileLoop();
}

function performLivingJarSpin(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 6.5);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 90);
  const dir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );

  safeSound(mob.dimension, "random.explode", mob.location, 1.45, 0.65);
  safeParticle(mob.dimension, "elden:shockwave_dust", {
    x: mob.location.x,
    y: mob.location.y + 0.35,
    z: mob.location.z,
  });

  try {
    mob.applyKnockback({ x: dir.x * 1.35, z: dir.z * 1.35 }, 0.24);
  } catch {
    // 無視
  }

  const hits = getNearbyAlivePlayers(mob.dimension, mob.location, 3.6);
  for (const player of hits) {
    if (!tryDamagePlayer(player, 6, EntityDamageCause.entityAttack, mob)) continue;
    const pDir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
    try {
      player.applyKnockback({ x: pDir.x * 1.1, z: pDir.z * 1.1 }, 0.32);
    } catch {
      // 無視
    }
  }
}

function performGodskinApostle(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 20.0);
  if (nearby.length === 0) return;
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  // 8〜20m: 黒炎弾投擲
  if (closest.dist >= 8.0 && closest.dist <= 20.0) {
    skillCooldownUntil.set(mob.id, now + 90);
    const startPos: Vector3 = {
      x: mob.location.x,
      y: mob.location.y + 1.45,
      z: mob.location.z,
    };
    const dir = normalize3D(
      closest.player.location.x - startPos.x,
      closest.player.location.y + 1.0 - startPos.y,
      closest.player.location.z - startPos.z
    );
    safeSound(mob.dimension, "mob.blaze.shoot", startPos, 0.9, 1.0);
    safeParticle(mob.dimension, "elden:black_flame", startPos);

    activeProjectiles.push({
      attackerId: mob.id,
      dimensionId: mob.dimension.id,
      pos: startPos,
      vel: dir,
      speed: 1.55,
      damage: 7,
      particle: "elden:black_flame",
      secondaryParticle: "elden:destined_death",
      hitRadius: 1.5,
      stepsRemaining: 18,
      targetPlayerId: closest.player.id,
      homing: false,
      fireSeconds: 3,
    });
    ensureProjectileLoop();
    return;
  }

  // 近接(4.8m以内): 黒炎回転連撃
  if (closest.dist <= 4.8) {
    skillCooldownUntil.set(mob.id, now + 95);
    for (const delay of [0, 8]) {
      system.runTimeout(() => {
        if (!isEntityAlive(mob)) return;
        const center: Vector3 = { x: mob.location.x, y: mob.location.y + 1.0, z: mob.location.z };
        safeSound(mob.dimension, "item.trident.riptide_2", center, 1.05, 0.95);
        safeParticle(mob.dimension, "elden:black_flame", center);
        for (let k = 0; k < 4; k++) {
          const angle = (Math.PI * 2 * k) / 4;
          safeParticle(mob.dimension, "elden:slash_arc_crimson", {
            x: center.x + Math.cos(angle) * 2.4,
            y: center.y,
            z: center.z + Math.sin(angle) * 2.4,
          });
        }
        const closeHits = getNearbyAlivePlayers(mob.dimension, mob.location, 4.4);
        for (const p of closeHits) {
          if (!tryDamagePlayer(p, 5, EntityDamageCause.fire, mob)) continue;
          try {
            p.setOnFire(2, true);
            const kDir = normalizeXZ(p.location.x - mob.location.x, p.location.z - mob.location.z);
            p.applyKnockback({ x: kDir.x * 0.75, z: kDir.z * 0.75 }, 0.2);
          } catch {
            // 無視
          }
        }
      }, delay);
    }
  }
}

function performNightsCavalryCharge(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 12.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 95);
  const dir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  safeSound(mob.dimension, "mob.horse.gallop", mob.location, 0.85, 1.0);
  safeSound(mob.dimension, "mob.ravager.roar", mob.location, 1.1, 0.85);
  safeParticle(mob.dimension, "elden:shockwave_dust", {
    x: mob.location.x,
    y: mob.location.y + 0.35,
    z: mob.location.z,
  });

  try {
    mob.applyKnockback({ x: dir.x * 2.0, z: dir.z * 2.0 }, 0.16);
  } catch {
    // 無視
  }

  const hitIds = new Set<string>();
  const applyChargeHits = () => {
    if (!isEntityAlive(mob)) return;
    safeParticle(mob.dimension, "elden:shockwave_dust", {
      x: mob.location.x,
      y: mob.location.y + 0.35,
      z: mob.location.z,
    });
    const hits = getNearbyAlivePlayers(mob.dimension, mob.location, 3.6);
    for (const player of hits) {
      if (hitIds.has(player.id)) continue;
      if (!tryDamagePlayer(player, 8, EntityDamageCause.entityAttack, mob)) continue;
      hitIds.add(player.id);
      const pDir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
      try {
        player.applyKnockback({ x: pDir.x * 1.45, z: pDir.z * 1.45 }, 0.42);
      } catch {
        // 無視
      }
    }
  };

  applyChargeHits();
  system.runTimeout(applyChargeHits, 5);
}

function performTrollEarthshaker(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 7.5);
  if (nearby.length === 0) return;

  skillCooldownUntil.set(mob.id, now + 115);
  const center: Vector3 = { x: mob.location.x, y: mob.location.y + 0.35, z: mob.location.z };
  safeSound(mob.dimension, "mob.ravager.roar", center, 0.7, 1.0);
  safeSound(mob.dimension, "random.explode", center, 0.65, 1.0);
  safeParticle(mob.dimension, "elden:earthshaker_wave", center);
  safeParticle(mob.dimension, "elden:shockwave_dust", center);

  for (let k = 0; k < 6; k++) {
    const angle = (Math.PI * 2 * k) / 6;
    safeParticle(mob.dimension, "elden:earthshaker_wave", {
      x: center.x + Math.cos(angle) * 4.0,
      y: center.y,
      z: center.z + Math.sin(angle) * 4.0,
    });
  }

  for (const player of nearby) {
    if (!tryDamagePlayer(player, 9, EntityDamageCause.entityAttack, mob)) continue;
    const dir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
    try {
      player.applyKnockback({ x: dir.x * 1.6, z: dir.z * 1.6 }, 0.58);
    } catch {
      // 無視
    }
  }
}

function performSanguineNobleCombo(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 5.5);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 90);
  const dashDir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  try {
    mob.applyKnockback({ x: dashDir.x * 0.95, z: dashDir.z * 0.95 }, 0.12);
  } catch {
    // 無視
  }

  for (const delay of [0, 6]) {
    system.runTimeout(() => {
      if (!isEntityAlive(mob)) return;
      const slashPos: Vector3 = {
        x: mob.location.x + dashDir.x * 1.5,
        y: mob.location.y + 1.0,
        z: mob.location.z + dashDir.z * 1.5,
      };
      safeSound(mob.dimension, "item.trident.riptide_2", slashPos, 1.3, 0.9);
      safeParticle(mob.dimension, "elden:slash_arc_crimson", slashPos);
      safeParticle(mob.dimension, "elden:blood_slash", slashPos);

      const hits = getNearbyAlivePlayers(mob.dimension, mob.location, 4.0);
      for (const player of hits) {
        if (!tryDamagePlayer(player, 5, EntityDamageCause.entityAttack, mob)) continue;
        applyStatusBuildup(player, "bleed", 28, mob);
        const pDir = normalizeXZ(player.location.x - mob.location.x, player.location.z - mob.location.z);
        try {
          player.applyKnockback({ x: pDir.x * 0.5, z: pDir.z * 0.5 }, 0.16);
        } catch {
          // 無視
        }
      }
    }, delay);
  }
}

function performImpLunge(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 8.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 75);
  const dir = normalizeXZ(
    closest.player.location.x - mob.location.x,
    closest.player.location.z - mob.location.z
  );
  safeSound(mob.dimension, "mob.phantom.flap", mob.location, 1.6, 0.85);
  safeParticle(mob.dimension, "elden:dodge_trail", {
    x: mob.location.x,
    y: mob.location.y + 0.6,
    z: mob.location.z,
  });

  try {
    mob.applyKnockback({ x: dir.x * 1.6, z: dir.z * 1.6 }, 0.3);
  } catch {
    // 無視
  }

  const hitIds = new Set<string>();
  const applyBite = () => {
    if (!isEntityAlive(mob)) return;
    const hits = getNearbyAlivePlayers(mob.dimension, mob.location, 3.0);
    for (const player of hits) {
      if (hitIds.has(player.id)) continue;
      if (!tryDamagePlayer(player, 4, EntityDamageCause.entityAttack, mob)) continue;
      hitIds.add(player.id);
      applyStatusBuildup(player, "bleed", 24, mob);
      safeParticle(mob.dimension, "elden:blood_slash", {
        x: player.location.x,
        y: player.location.y + 0.9,
        z: player.location.z,
      });
    }
  };

  applyBite();
  system.runTimeout(applyBite, 4);
}

function performKindredOfRotCast(mob: Entity, now: number): void {
  const nearby = getNearbyAlivePlayers(mob.dimension, mob.location, 20.0);
  const closest = getClosestPlayer(nearby, mob.location);
  if (!closest) return;

  skillCooldownUntil.set(mob.id, now + 95);
  const startPos: Vector3 = {
    x: mob.location.x,
    y: mob.location.y + 1.25,
    z: mob.location.z,
  };
  const baseDir = normalize3D(
    closest.player.location.x - startPos.x,
    closest.player.location.y + 0.95 - startPos.y,
    closest.player.location.z - startPos.z
  );

  // 近距離なら後方ステップして牽制
  if (closest.dist < 4.5) {
    const back = normalizeXZ(mob.location.x - closest.player.location.x, mob.location.z - closest.player.location.z);
    try {
      mob.applyKnockback({ x: back.x * 1.0, z: back.z * 1.0 }, 0.22);
    } catch {
      // 無視
    }
  }

  safeSound(mob.dimension, "mob.witch.ambient", startPos, 1.2, 0.95);
  safeParticle(mob.dimension, "elden:rot_spore", startPos);

  const baseYaw = Math.atan2(baseDir.z, baseDir.x);
  for (const offsetDeg of [-10, 0, 10]) {
    const rad = baseYaw + (offsetDeg * Math.PI) / 180;
    const horizLen = Math.hypot(baseDir.x, baseDir.z) || 0.01;
    const vel = normalize3D(Math.cos(rad) * horizLen, baseDir.y, Math.sin(rad) * horizLen);
    activeProjectiles.push({
      attackerId: mob.id,
      dimensionId: mob.dimension.id,
      pos: startPos,
      vel,
      speed: 1.55,
      damage: 4,
      particle: "elden:rot_spore",
      hitRadius: 1.3,
      stepsRemaining: 18,
      targetPlayerId: closest.player.id,
      homing: offsetDeg === 0,
      rotAmount: 26,
    });
  }
  ensureProjectileLoop();
}

/**
 * 雑魚モブ 15 種の固有スキル AI を処理する（10 tick 毎呼び出し想定）。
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
      case "elden:crucible_knight":
        performCrucibleTailSweep(mob, now);
        break;
      case "elden:albinauric":
        performAlbinauricCartwheel(mob, now);
        break;
      case "elden:godrick_soldier":
        performGodrickSoldierThrust(mob, now);
        break;
      case "elden:glintstone_sorcerer":
        performGlintstoneSorcererCast(mob, now);
        break;
      case "elden:black_knife_assassin":
        performBlackKnifeStrike(mob, now);
        break;
      case "elden:living_jar":
        performLivingJarSpin(mob, now);
        break;
      case "elden:godskin_apostle":
        performGodskinApostle(mob, now);
        break;
      case "elden:nights_cavalry":
        performNightsCavalryCharge(mob, now);
        break;
      case "elden:troll":
        performTrollEarthshaker(mob, now);
        break;
      case "elden:sanguine_noble":
        performSanguineNobleCombo(mob, now);
        break;
      case "elden:imp":
        performImpLunge(mob, now);
        break;
      case "elden:kindred_of_rot":
        performKindredOfRotCast(mob, now);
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

  if (attacker.typeId === "elden:cleanrot_knight" || attacker.typeId === "elden:kindred_of_rot") {
    if (target instanceof Player && isPlayerInvulnerable(target)) {
      notifyDodgeSuccess(target);
      return;
    }
    applyStatusBuildup(target, "scarlet_rot", attacker.typeId === "elden:kindred_of_rot" ? 24 : 28, attacker);
    return;
  }

  if (attacker.typeId === "elden:sanguine_noble" || attacker.typeId === "elden:imp") {
    if (target instanceof Player && isPlayerInvulnerable(target)) {
      notifyDodgeSuccess(target);
      return;
    }
    applyStatusBuildup(target, "bleed", attacker.typeId === "elden:sanguine_noble" ? 22 : 18, attacker);
    return;
  }

  if (attacker.typeId === "elden:godskin_apostle") {
    if (target instanceof Player && isPlayerInvulnerable(target)) {
      notifyDodgeSuccess(target);
      return;
    }
    try {
      target.setOnFire(2, true);
    } catch {
      // 無視
    }
    return;
  }

  if (attacker.typeId === "elden:black_knife_assassin") {
    if (target instanceof Player && isPlayerInvulnerable(target)) {
      notifyDodgeSuccess(target);
      return;
    }
    applyStatusBuildup(target, "bleed", 24, attacker);
    if (target instanceof Player) {
      applyDestinedDeathDebuff(target);
    }
  }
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
