import { Block, Dimension, Entity, EntityDamageCause, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { isPlayerInvulnerable } from "../core/dodge.ts";
import { addRunes } from "../core/stats.ts";
import { applyDestinedDeathDebuff } from "../core/statusEffects.ts";
import { addDefeatedBoss } from "../core/storage.ts";

interface BossState {
  phase: 1 | 2;
  arenaOrigin: Vector3;
  cooldownUntilTick: number;
  actionState: "idle" | "telegraph" | "combo";
  pendingSkill: string;
  actionUntilTick: number;
  comboRemaining: number;
  nextComboTick: number;
  targetPos?: Vector3;
  patternIndex: number;
  lastWarpTick: number;
}

interface ActiveProjectile {
  bossId: string;
  dimensionId: string;
  kind: "linear_bolt" | "homing_star" | "golden_ring";
  pos: Vector3;
  vel: Vector3;
  speed: number;
  damage: number;
  particle: string;
  secondaryParticle?: string;
  hitRadius: number;
  ringRadius: number;
  maxRingRadius: number;
  baseY: number;
  expiresAtTick: number;
  applyDestinedDeath: boolean;
  hitPlayerIds: Set<string>;
  targetPlayerId?: string;
}

const bossStates = new Map<string, BossState>();
const bossCombatants = new Map<string, Set<string>>();
const activeEffects: ActiveProjectile[] = [];
const dodgeNoticeCooldown = new Map<string, number>();

function isAlive(entity: Entity): boolean {
  if (!entity.isValid) return false;
  try {
    const hp = entity.getComponent("minecraft:health");
    return hp ? hp.currentValue > 0 : true;
  } catch {
    return false;
  }
}

function distance(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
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

function safeParticle(dimension: Dimension, id: string, location: Vector3): void {
  try {
    dimension.spawnParticle(id, location);
  } catch {
    // 無視
  }
}

function safeSound(dimension: Dimension, id: string, location: Vector3, pitch: number, volume: number): void {
  try {
    dimension.playSound(id, location, { pitch, volume });
  } catch {
    // 無視
  }
}

function notifyDodgeSuccess(player: Player): void {
  const now = system.currentTick;
  if (now < (dodgeNoticeCooldown.get(player.id) ?? 0)) return;
  dodgeNoticeCooldown.set(player.id, now + 10);
  try {
    player.playSound("random.orb", { pitch: 1.9, volume: 0.6 });
    player.onScreenDisplay.setActionBar("§b§l✦ 回避成功！ ✦");
  } catch {
    // 無視
  }
}

function tryDamagePlayer(
  player: Player,
  amount: number,
  cause: EntityDamageCause,
  attacker?: Entity,
  destinedDeath = false
): boolean {
  if (!isAlive(player)) return false;
  if (isPlayerInvulnerable(player)) {
    notifyDodgeSuccess(player);
    return false;
  }
  try {
    const hit = player.applyDamage(amount, { cause, damagingEntity: attacker });
    if (hit && destinedDeath) {
      applyDestinedDeathDebuff(player);
    }
    return hit;
  } catch {
    return false;
  }
}

function getAlivePlayersNear(dimension: Dimension, center: Vector3, maxDistance: number): Player[] {
  try {
    return dimension
      .getEntities({ type: "minecraft:player", location: center, maxDistance })
      .filter((e): e is Player => e instanceof Player && isAlive(e));
  } catch {
    return [];
  }
}

function getClosestPlayer(players: Player[], origin: Vector3): Player | null {
  let closest: Player | null = null;
  let bestDistSq = Infinity;
  for (const p of players) {
    const dx = p.location.x - origin.x;
    const dy = p.location.y - origin.y;
    const dz = p.location.z - origin.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      closest = p;
    }
  }
  return closest;
}

function ensureCombatantsSet(bossId: string): Set<string> {
  let set = bossCombatants.get(bossId);
  if (!set) {
    set = new Set<string>();
    bossCombatants.set(bossId, set);
  }
  return set;
}

function ensureBossState(boss: Entity, now: number): BossState {
  let state = bossStates.get(boss.id);
  if (!state) {
    state = {
      phase: 1,
      arenaOrigin: { ...boss.location },
      cooldownUntilTick: now + 24,
      actionState: "idle",
      pendingSkill: "",
      actionUntilTick: 0,
      comboRemaining: 0,
      nextComboTick: 0,
      patternIndex: 0,
      lastWarpTick: now,
    };
    bossStates.set(boss.id, state);
  }
  return state;
}

function spawnLinearBolt(
  boss: Entity,
  targetPos: Vector3,
  options: {
    particle: string;
    secondaryParticle?: string;
    speed: number;
    damage: number;
    hitRadius: number;
    lifeTicks: number;
    yawOffsetRad?: number;
    applyDestinedDeath?: boolean;
  }
): void {
  const startPos: Vector3 = {
    x: boss.location.x,
    y: boss.location.y + 1.6,
    z: boss.location.z,
  };
  let dir = normalize3D(
    targetPos.x - startPos.x,
    targetPos.y + 1.0 - startPos.y,
    targetPos.z - startPos.z
  );
  if (options.yawOffsetRad) {
    const c = Math.cos(options.yawOffsetRad);
    const s = Math.sin(options.yawOffsetRad);
    dir = {
      x: dir.x * c - dir.z * s,
      y: dir.y,
      z: dir.x * s + dir.z * c,
    };
  }
  activeEffects.push({
    bossId: boss.id,
    dimensionId: boss.dimension.id,
    kind: "linear_bolt",
    pos: startPos,
    vel: dir,
    speed: options.speed,
    damage: options.damage,
    particle: options.particle,
    secondaryParticle: options.secondaryParticle,
    hitRadius: options.hitRadius,
    ringRadius: 0,
    maxRingRadius: 0,
    baseY: startPos.y,
    expiresAtTick: system.currentTick + options.lifeTicks,
    applyDestinedDeath: options.applyDestinedDeath ?? false,
    hitPlayerIds: new Set<string>(),
  });
}

function areaDamageWithKnockback(
  boss: Entity,
  center: Vector3,
  radius: number,
  damage: number,
  cause: EntityDamageCause,
  knockbackForce: number,
  verticalForce: number,
  destinedDeath = false
): void {
  const players = getAlivePlayersNear(boss.dimension, center, radius);
  for (const p of players) {
    if (!tryDamagePlayer(p, damage, cause, boss, destinedDeath)) continue;
    const dir = normalizeXZ(p.location.x - center.x, p.location.z - center.z);
    try {
      p.applyKnockback({ x: dir.x * knockbackForce, z: dir.z * knockbackForce }, verticalForce);
    } catch {
      // 無視
    }
  }
}

function findSafeArenaWarpLocation(dimension: Dimension, origin: Vector3): Vector3 | null {
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 7;
    const tx = Math.floor(origin.x + Math.cos(angle) * dist) + 0.5;
    const tz = Math.floor(origin.z + Math.sin(angle) * dist) + 0.5;
    for (let dy = 3; dy >= -3; dy--) {
      const ty = Math.floor(origin.y) + dy;
      try {
        const below = dimension.getBlock({ x: tx, y: ty - 1, z: tz });
        const b0 = dimension.getBlock({ x: tx, y: ty, z: tz });
        const b1 = dimension.getBlock({ x: tx, y: ty + 1, z: tz });
        const b2 = dimension.getBlock({ x: tx, y: ty + 2, z: tz });
        const b3 = dimension.getBlock({ x: tx, y: ty + 3, z: tz });
        if (!below || !b0 || !b1 || !b2 || !b3) continue;
        if (below.isAir) continue;
        if ((b0.isAir || b0.isLiquid) && b1.isAir && b2.isAir && b3.isAir) {
          return { x: tx, y: ty, z: tz };
        }
      } catch {
        // チャンク未ロード等は次の候補へ
      }
    }
  }
  return null;
}

function tickMargitAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    const loc = { x: boss.location.x, y: boss.location.y + 1.5, z: boss.location.z };
    safeSound(boss.dimension, "mob.enderdragon.growl", loc, 1.0, 1.2);
    safeParticle(boss.dimension, "elden:elden_stars", loc);
    for (const p of nearbyPlayers) {
      p.sendMessage("§6§l[忌み鬼、マルギット] §r§e「……愚かなる褪せ人よ。黄金の剣に散るがいい！」");
    }
  }

  if (state.actionState === "telegraph") {
    const marker = state.targetPos ?? boss.location;
    safeParticle(boss.dimension, "elden:elden_stars", { x: marker.x, y: marker.y + 0.5, z: marker.z });
    if (now < state.actionUntilTick) return;

    // 跳躍光のハンマー叩きつけ実行
    const dir = normalizeXZ(marker.x - boss.location.x, marker.z - boss.location.z);
    try {
      if (distance(boss.location, marker) <= 12) {
        boss.applyKnockback({ x: dir.x * 1.4, z: dir.z * 1.4 }, -0.2);
      }
    } catch {
      // 無視
    }
    const impactCenter = boss.location;
    safeSound(boss.dimension, "random.explode", impactCenter, 0.9, 1.1);
    safeParticle(boss.dimension, "elden:shockwave_dust", { x: impactCenter.x, y: impactCenter.y + 0.3, z: impactCenter.z });
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 2 * i) / 4;
      safeParticle(boss.dimension, "elden:shockwave_dust", {
        x: impactCenter.x + Math.cos(a) * 2.8,
        y: impactCenter.y + 0.25,
        z: impactCenter.z + Math.sin(a) * 2.8,
      });
    }
    safeParticle(boss.dimension, "elden:elden_stars", { x: impactCenter.x, y: impactCenter.y + 0.8, z: impactCenter.z });
    safeParticle(boss.dimension, "elden:gravity_wave", { x: impactCenter.x, y: impactCenter.y + 0.5, z: impactCenter.z });
    areaDamageWithKnockback(boss, impactCenter, 5.5, 12, EntityDamageCause.entityAttack, 1.5, 0.45);

    state.actionState = "idle";
    state.cooldownUntilTick = now + (state.phase === 2 ? 46 : 64);
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "light_daggers") {
      safeSound(boss.dimension, "random.bow", boss.location, 1.4, 0.9);
      spawnLinearBolt(boss, target.location, {
        particle: "elden:grace_guidance",
        speed: 4.4,
        damage: 8,
        hitRadius: 1.5,
        lifeTicks: 32,
      });
    } else if (state.pendingSkill === "light_sword_combo") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.35, z: dir.z * 1.35 }, 0.12);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 1.2, 1.1);
      safeParticle(boss.dimension, "elden:slash_arc_gold", {
        x: boss.location.x + dir.x * 1.6,
        y: boss.location.y + 1.2,
        z: boss.location.z + dir.z * 1.6,
      });
      safeParticle(boss.dimension, "elden:grace_guidance", { x: boss.location.x, y: boss.location.y + 1.2, z: boss.location.z });
      areaDamageWithKnockback(boss, boss.location, 4.2, 10, EntityDamageCause.entityAttack, 0.85, 0.22);
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 44 : 62);
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const dist = distance(boss.location, target.location);
  const roll = state.patternIndex % (state.phase === 2 ? 3 : 2);
  state.patternIndex += 1;

  if (roll === 0 || (dist > 11 && state.phase === 1)) {
    // 光の短剣3連射
    state.actionState = "combo";
    state.pendingSkill = "light_daggers";
    state.comboRemaining = 3;
    state.nextComboTick = now;
  } else if (roll === 1 || state.phase === 1) {
    // 跳躍光のハンマー叩きつけ（1秒テレグラフ）
    state.actionState = "telegraph";
    state.pendingSkill = "hammer_slam";
    state.targetPos = { ...target.location };
    state.actionUntilTick = now + 20;
    const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
    try {
      boss.applyKnockback({ x: dir.x * 0.55, z: dir.z * 0.55 }, 0.78);
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.ghast.charge", boss.location, 1.1, 1.0);
    for (const p of nearbyPlayers) {
      try {
        p.onScreenDisplay.setActionBar("§e⚠ マルギットが光のハンマーを振り上げた！（1秒後に衝撃波）");
      } catch {
        // 無視
      }
    }
  } else {
    // 第2形態: 光の剣高速斬撃コンボ
    state.actionState = "combo";
    state.pendingSkill = "light_sword_combo";
    state.comboRemaining = 3;
    state.nextComboTick = now;
  }
}

function tickMalikethAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  if (state.actionState === "telegraph") {
    safeParticle(boss.dimension, "elden:destined_death", {
      x: boss.location.x,
      y: boss.location.y + 1.2,
      z: boss.location.z,
    });
    if (now < state.actionUntilTick) return;

    // 広範囲「運命の死」爆発
    const center = boss.location;
    safeSound(boss.dimension, "random.explode", center, 0.75, 1.25);
    safeSound(boss.dimension, "mob.wither.shoot", center, 0.8, 1.0);
    safeParticle(boss.dimension, "elden:destined_death", { x: center.x, y: center.y + 1.0, z: center.z });
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      safeParticle(boss.dimension, "elden:destined_death", {
        x: center.x + Math.cos(a) * 3.8,
        y: center.y + 0.8,
        z: center.z + Math.sin(a) * 3.8,
      });
    }
    areaDamageWithKnockback(boss, center, 7.0, 14, EntityDamageCause.magic, 1.6, 0.45, true);

    state.actionState = "idle";
    state.cooldownUntilTick = now + 52;
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "destined_death_slashes") {
      safeSound(boss.dimension, "mob.wither.shoot", boss.location, 1.2, 0.9);
      safeParticle(boss.dimension, "elden:slash_arc_destined", {
        x: boss.location.x,
        y: boss.location.y + 1.5,
        z: boss.location.z,
      });
      spawnLinearBolt(boss, target.location, {
        particle: "elden:slash_arc_destined",
        secondaryParticle: "elden:destined_death",
        speed: 4.8,
        damage: 11,
        hitRadius: 1.75,
        lifeTicks: 32,
        applyDestinedDeath: true,
      });
    } else if (state.pendingSkill === "black_blade_rush") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.5, z: dir.z * 1.5 }, 0.14);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 0.8, 1.15);
      safeParticle(boss.dimension, "elden:slash_arc_destined", {
        x: boss.location.x + dir.x * 1.8,
        y: boss.location.y + 1.3,
        z: boss.location.z + dir.z * 1.8,
      });
      safeParticle(boss.dimension, "elden:destined_death", {
        x: boss.location.x + dir.x * 1.8,
        y: boss.location.y + 1.3,
        z: boss.location.z + dir.z * 1.8,
      });
      areaDamageWithKnockback(boss, boss.location, 4.5, 13, EntityDamageCause.entityAttack, 1.1, 0.28, true);
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + 48;
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const roll = state.patternIndex % 3;
  state.patternIndex += 1;

  if (roll === 0) {
    // 空中跳躍からの「死のルーンの斬撃波」3連
    const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
    try {
      boss.applyKnockback({ x: -dir.x * 0.3, z: -dir.z * 0.3 }, 0.85);
    } catch {
      // 無視
    }
    state.actionState = "combo";
    state.pendingSkill = "destined_death_slashes";
    state.comboRemaining = 3;
    state.nextComboTick = now + 4;
  } else if (roll === 1) {
    // 広範囲「運命の死」爆発（テレグラフ）
    state.actionState = "telegraph";
    state.pendingSkill = "destined_death_explosion";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "mob.wither.ambient", boss.location, 0.7, 1.1);
    for (const p of nearbyPlayers) {
      try {
        p.onScreenDisplay.setActionBar("§4⚠ マリケスが「運命の死」を解き放つ！");
      } catch {
        // 無視
      }
    }
  } else {
    // 黒き剣の高速連撃
    state.actionState = "combo";
    state.pendingSkill = "black_blade_rush";
    state.comboRemaining = 2;
    state.nextComboTick = now;
  }
}

function tickEldenBeastAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  if (state.actionState === "telegraph") {
    safeParticle(boss.dimension, "elden:elden_stars", {
      x: boss.location.x,
      y: boss.location.y + (state.pendingSkill === "golden_ring" ? 0.3 : 2.0),
      z: boss.location.z,
    });
    if (now < state.actionUntilTick) return;

    if (state.pendingSkill === "nebula_explosion") {
      const center = boss.location;
      safeSound(boss.dimension, "random.explode", center, 0.7, 1.3);
      safeSound(boss.dimension, "beacon.deactivate", center, 1.2, 1.1);
      safeParticle(boss.dimension, "elden:elden_stars", { x: center.x, y: center.y + 1.5, z: center.z });
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        safeParticle(boss.dimension, "elden:grace_guidance", {
          x: center.x + Math.cos(a) * 4.5,
          y: center.y + 1.2,
          z: center.z + Math.sin(a) * 4.5,
        });
      }
      areaDamageWithKnockback(boss, center, 8.5, 16, EntityDamageCause.magic, 1.7, 0.5);
    } else if (state.pendingSkill === "golden_ring") {
      safeSound(boss.dimension, "beacon.power", boss.location, 1.4, 1.2);
      activeEffects.push({
        bossId: boss.id,
        dimensionId: boss.dimension.id,
        kind: "golden_ring",
        pos: { ...boss.location },
        vel: { x: 0, y: 0, z: 0 },
        speed: 3.2,
        damage: 15,
        particle: "elden:elden_stars",
        hitRadius: 2.2,
        ringRadius: 2.5,
        maxRingRadius: 17.5,
        baseY: boss.location.y,
        expiresAtTick: now + 24,
        applyDestinedDeath: false,
        hitPlayerIds: new Set<string>(),
      });
    }

    state.actionState = "idle";
    state.cooldownUntilTick = now + 52;
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    const offsets = [-0.14, 0.14, -0.06, 0.06];
    const idx = 4 - state.comboRemaining;
    safeSound(boss.dimension, "beacon.activate", boss.location, 1.5, 0.9);
    safeParticle(boss.dimension, "elden:slash_arc_gold", {
      x: boss.location.x,
      y: boss.location.y + 1.6,
      z: boss.location.z,
    });
    spawnLinearBolt(boss, target.location, {
      particle: "elden:golden_wave",
      secondaryParticle: "elden:slash_arc_gold",
      speed: 4.8,
      damage: 13,
      hitRadius: 1.8,
      lifeTicks: 36,
      yawOffsetRad: offsets[idx] ?? 0,
    });

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + 50;
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  // 一定間隔でアリーナ内ワープ移動
  if (now - state.lastWarpTick >= 160) {
    const safeLoc = findSafeArenaWarpLocation(boss.dimension, state.arenaOrigin);
    if (safeLoc) {
      safeParticle(boss.dimension, "elden:elden_stars", { x: boss.location.x, y: boss.location.y + 1.5, z: boss.location.z });
      safeSound(boss.dimension, "mob.endermen.portal", boss.location, 0.85, 1.1);
      try {
        boss.teleport(safeLoc, { facingLocation: target.location });
      } catch {
        // 無視
      }
      safeParticle(boss.dimension, "elden:elden_stars", { x: safeLoc.x, y: safeLoc.y + 1.5, z: safeLoc.z });
      safeSound(boss.dimension, "mob.endermen.portal", safeLoc, 1.15, 1.1);
      state.lastWarpTick = now;
      state.cooldownUntilTick = now + 20;
      return;
    }
  }

  const roll = state.patternIndex % 4;
  state.patternIndex += 1;

  if (roll === 0) {
    // 黄金聖剣4連遠距離光波
    state.actionState = "combo";
    state.pendingSkill = "golden_sword_waves";
    state.comboRemaining = 4;
    state.nextComboTick = now;
  } else if (roll === 1) {
    // 黄金の星雲爆発（テレグラフ）
    state.actionState = "telegraph";
    state.pendingSkill = "nebula_explosion";
    state.actionUntilTick = now + 20;
    safeSound(boss.dimension, "beacon.ambient", boss.location, 0.8, 1.1);
    for (const p of nearbyPlayers) {
      try {
        p.onScreenDisplay.setActionBar("§e⚠ エルデの獣が黄金の星雲を凝縮している！");
      } catch {
        // 無視
      }
    }
  } else if (roll === 2) {
    // 追尾弾「エルデの流星」
    safeSound(boss.dimension, "beacon.power", boss.location, 1.7, 1.0);
    const spawnPos = { x: boss.location.x, y: boss.location.y + 2.4, z: boss.location.z };
    safeParticle(boss.dimension, "elden:elden_stars", spawnPos);
    activeEffects.push({
      bossId: boss.id,
      dimensionId: boss.dimension.id,
      kind: "homing_star",
      pos: spawnPos,
      vel: { x: 0, y: 0.1, z: 0 },
      speed: 2.1,
      damage: 14,
      particle: "elden:elden_stars",
      hitRadius: 2.3,
      ringRadius: 0,
      maxRingRadius: 0,
      baseY: spawnPos.y,
      expiresAtTick: now + 68,
      applyDestinedDeath: false,
      hitPlayerIds: new Set<string>(),
      targetPlayerId: target.id,
    });
    state.cooldownUntilTick = now + 48;
  } else {
    // 足元から広がる「黄金の輪」（テレグラフ）
    state.actionState = "telegraph";
    state.pendingSkill = "golden_ring";
    state.actionUntilTick = now + 20;
    safeSound(boss.dimension, "note.chime", boss.location, 0.9, 1.2);
    for (const p of nearbyPlayers) {
      try {
        p.onScreenDisplay.setActionBar("§6⚠ 「黄金の輪」が広がる！（タイミングよくジャンプで回避）");
      } catch {
        // 無視
      }
    }
  }
}

function updateActiveEffects(now: number): void {
  for (let i = activeEffects.length - 1; i >= 0; i--) {
    const eff = activeEffects[i];
    if (now > eff.expiresAtTick) {
      activeEffects.splice(i, 1);
      continue;
    }

    let dimension: Dimension;
    try {
      dimension = world.getDimension(eff.dimensionId);
    } catch {
      activeEffects.splice(i, 1);
      continue;
    }
    const boss = world.getEntity(eff.bossId);

    if (eff.kind === "linear_bolt") {
      // 3サブステップで高速飛翔体のすり抜けを防止
      let hitAny = false;
      const subStep = eff.speed / 3;
      for (let s = 0; s < 3; s++) {
        eff.pos = {
          x: eff.pos.x + eff.vel.x * subStep,
          y: eff.pos.y + eff.vel.y * subStep,
          z: eff.pos.z + eff.vel.z * subStep,
        };
        if (s === 1) {
          safeParticle(dimension, eff.particle, eff.pos);
          if (eff.secondaryParticle) {
            safeParticle(dimension, eff.secondaryParticle, eff.pos);
          }
        }
        const nearPlayers = getAlivePlayersNear(dimension, eff.pos, eff.hitRadius);
        for (const p of nearPlayers) {
          if (eff.hitPlayerIds.has(p.id)) continue;
          eff.hitPlayerIds.add(p.id);
          tryDamagePlayer(
            p,
            eff.damage,
            EntityDamageCause.magic,
            boss && boss.isValid ? boss : undefined,
            eff.applyDestinedDeath
          );
          hitAny = true;
        }
      }
      if (hitAny && eff.particle === "elden:grace_guidance") {
        activeEffects.splice(i, 1);
      }
    } else if (eff.kind === "homing_star") {
      const targetEntity = eff.targetPlayerId ? world.getEntity(eff.targetPlayerId) : undefined;
      if (targetEntity instanceof Player && isAlive(targetEntity) && targetEntity.dimension.id === eff.dimensionId) {
        const dir = normalize3D(
          targetEntity.location.x - eff.pos.x,
          targetEntity.location.y + 1.0 - eff.pos.y,
          targetEntity.location.z - eff.pos.z
        );
        eff.vel = dir;
      }
      eff.pos = {
        x: eff.pos.x + eff.vel.x * eff.speed,
        y: eff.pos.y + eff.vel.y * eff.speed,
        z: eff.pos.z + eff.vel.z * eff.speed,
      };
      safeParticle(dimension, eff.particle, eff.pos);

      const nearPlayers = getAlivePlayersNear(dimension, eff.pos, eff.hitRadius);
      if (nearPlayers.length > 0) {
        let detonated = false;
        for (const p of nearPlayers) {
          const hit = tryDamagePlayer(
            p,
            eff.damage,
            EntityDamageCause.magic,
            boss && boss.isValid ? boss : undefined
          );
          if (hit) detonated = true;
        }
        if (detonated) {
          safeSound(dimension, "random.explode", eff.pos, 1.3, 0.85);
          activeEffects.splice(i, 1);
        }
      }
    } else if (eff.kind === "golden_ring") {
      eff.ringRadius += eff.speed;
      if (eff.ringRadius > eff.maxRingRadius) {
        activeEffects.splice(i, 1);
        continue;
      }
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        safeParticle(dimension, eff.particle, {
          x: eff.pos.x + Math.cos(a) * eff.ringRadius,
          y: eff.baseY + 0.35,
          z: eff.pos.z + Math.sin(a) * eff.ringRadius,
        });
      }
      const candidates = getAlivePlayersNear(dimension, eff.pos, eff.ringRadius + eff.hitRadius);
      for (const p of candidates) {
        if (eff.hitPlayerIds.has(p.id)) continue;
        const horizDist = Math.hypot(p.location.x - eff.pos.x, p.location.z - eff.pos.z);
        if (Math.abs(horizDist - eff.ringRadius) > eff.hitRadius) continue;
        // 地面付近のみヒット＝ジャンプや回避で避けられる
        if (Math.abs(p.location.y - eff.baseY) >= 1.3) continue;

        eff.hitPlayerIds.add(p.id);
        tryDamagePlayer(
          p,
          eff.damage,
          EntityDamageCause.magic,
          boss && boss.isValid ? boss : undefined
        );
      }
    }
  }
}

/**
 * 召喚台座を調べた際にボスを召喚する（再戦可・半径42m内の重複召喚防止）。
 */
export function handleBossAltarInteract(player: Player, block: Block, bossId: string): void {
  const def = ELDEN_MOBS[bossId];
  if (!def || !def.isBoss) return;

  const center: Vector3 = {
    x: block.location.x + 0.5,
    y: block.location.y + 0.5,
    z: block.location.z + 0.5,
  };

  try {
    const existing = block.dimension
      .getEntities({ type: bossId, location: center, maxDistance: 42 })
      .filter(isAlive);
    if (existing.length > 0) {
      player.sendMessage(`§eすでに「${def.nameJa}」が近くに召喚されている！`);
      player.playSound("random.click", { pitch: 0.7, volume: 0.8 });
      return;
    }
  } catch {
    // 無視
  }

  const spawnLoc: Vector3 = {
    x: block.location.x + 0.5,
    y: block.location.y + 1.5,
    z: block.location.z + 0.5,
  };

  let boss: Entity;
  try {
    boss = block.dimension.spawnEntity(bossId, spawnLoc);
  } catch {
    player.sendMessage("§cボスの召喚に失敗しました。周囲の空間を確認してください。");
    return;
  }

  const now = system.currentTick;
  bossStates.set(boss.id, {
    phase: 1,
    arenaOrigin: { ...spawnLoc },
    cooldownUntilTick: now + 24,
    actionState: "idle",
    pendingSkill: "",
    actionUntilTick: 0,
    comboRemaining: 0,
    nextComboTick: 0,
    patternIndex: 0,
    lastWarpTick: now,
  });

  const combatants = ensureCombatantsSet(boss.id);
  combatants.add(player.id);

  const fxParticle = bossId === "elden:maliketh" ? "elden:destined_death" : "elden:elden_stars";
  safeSound(block.dimension, "mob.wither.spawn", spawnLoc, 0.85, 1.2);
  safeParticle(block.dimension, fxParticle, spawnLoc);

  const nearbyPlayers = getAlivePlayersNear(block.dimension, spawnLoc, 48);
  for (const p of nearbyPlayers) {
    combatants.add(p.id);
    p.sendMessage(`§6§l[ボス出現] §r§e${def.nameJa} が降臨した！`);
    try {
      p.onScreenDisplay.setTitle(`§6${def.nameJa}`, {
        subtitle: `§7${def.nameEn}`,
        fadeInDuration: 8,
        stayDuration: 45,
        fadeOutDuration: 12,
      });
    } catch {
      // 無視
    }
  }
}

/**
 * ボス 3 体のステートマシン AI を更新する（4 tick 毎呼び出し想定）。
 */
export function tickBossAI(): void {
  const now = system.currentTick;
  updateActiveEffects(now);

  const uniqueBosses = new Map<string, Entity>();
  for (const player of world.getAllPlayers()) {
    if (!isAlive(player)) continue;
    try {
      const found = player.dimension.getEntities({
        families: ["elden_boss"],
        location: player.location,
        maxDistance: 56,
      });
      for (const boss of found) {
        if (!uniqueBosses.has(boss.id) && isAlive(boss)) {
          uniqueBosses.set(boss.id, boss);
        }
      }
    } catch {
      // 無視
    }
  }

  for (const boss of uniqueBosses.values()) {
    const state = ensureBossState(boss, now);
    const nearbyPlayers = getAlivePlayersNear(boss.dimension, boss.location, 48);

    const combatants = ensureCombatantsSet(boss.id);
    for (const p of nearbyPlayers) {
      combatants.add(p.id);
    }

    const target = getClosestPlayer(nearbyPlayers, boss.location);
    if (!target) {
      state.actionState = "idle";
      continue;
    }

    switch (boss.typeId) {
      case "elden:margit":
        tickMargitAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:maliketh":
        tickMalikethAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:elden_beast":
        tickEldenBeastAI(boss, state, target, nearbyPlayers, now);
        break;
    }
  }

  // 無効化されたボス状態の定期クリーンアップ
  if (now % 200 === 0) {
    for (const bossId of bossStates.keys()) {
      const entity = world.getEntity(bossId);
      if (!entity || !entity.isValid) {
        bossStates.delete(bossId);
        bossCombatants.delete(bossId);
      }
    }
  }
}

/**
 * ボスに攻撃したプレイヤーをそのボス個体の参加者セットへ記録する。
 */
export function trackBossCombatant(boss: Entity, attacker: Entity): void {
  if (!boss.isValid || !(attacker instanceof Player)) return;
  if (!ELDEN_MOBS[boss.typeId]?.isBoss) return;
  ensureCombatantsSet(boss.id).add(attacker.id);
}

/**
 * ボス撃破時に参加者および周辺生存プレイヤー全員へ称号・ルーン・確定報酬を配布する。
 */
export function handleBossDeathRewards(deadEntity: Entity): void {
  const def = ELDEN_MOBS[deadEntity.typeId];
  if (!def || !def.isBoss) return;

  const titleText =
    deadEntity.typeId === "elden:margit"
      ? "DEMIGOD FELLED"
      : deadEntity.typeId === "elden:maliketh"
        ? "LEGEND FELLED"
        : deadEntity.typeId === "elden:elden_beast"
          ? "GOD SLAIN"
          : "GREAT ENEMY FELLED";

  const drops = [...(def.guaranteedDrops ?? [])];
  if (deadEntity.typeId === "elden:elden_beast" && !drops.includes("elden:elden_remembrance")) {
    drops.push("elden:elden_remembrance");
  }

  const recorded = bossCombatants.get(deadEntity.id) ?? new Set<string>();
  const deathLoc = deadEntity.location;
  const deathDimId = deadEntity.dimension.id;

  for (const player of world.getAllPlayers()) {
    if (!isAlive(player)) continue;
    const isNear = player.dimension.id === deathDimId && distance(player.location, deathLoc) <= 48;
    if (!recorded.has(player.id) && !isNear) continue;

    try {
      player.onScreenDisplay.setTitle(`§6§l${titleText}`, {
        subtitle: `§e${def.nameJa} 撃破`,
        fadeInDuration: 10,
        stayDuration: 70,
        fadeOutDuration: 20,
      });
      player.playSound("ui.toast.challenge_complete", { pitch: 1.0, volume: 1.0 });
    } catch {
      // 無視
    }

    addRunes(player, def.runeReward);
    addDefeatedBoss(player, def.shortId);

    const inv = player.getComponent("minecraft:inventory")?.container;
    for (const itemId of drops) {
      try {
        const stack = new ItemStack(itemId, 1);
        if (inv) {
          const leftover = inv.addItem(stack);
          if (leftover) {
            player.dimension.spawnItem(leftover, player.location);
          }
        } else {
          player.dimension.spawnItem(stack, player.location);
        }
      } catch {
        // 無視
      }
    }

    player.sendMessage(
      `§6§l[${titleText}] §r§e${def.nameJa} を撃破！ §b+${def.runeReward.toLocaleString()} ルーン §e＆ 報酬アイテムを獲得！`
    );
  }

  bossStates.delete(deadEntity.id);
  bossCombatants.delete(deadEntity.id);
  for (let i = activeEffects.length - 1; i >= 0; i--) {
    if (activeEffects[i].bossId === deadEntity.id) {
      activeEffects.splice(i, 1);
    }
  }
}
