import { Block, Dimension, Entity, EntityDamageCause, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { isStanceBroken } from "../core/critical.ts";
import { isPlayerInvulnerable } from "../core/dodge.ts";
import { addRunes } from "../core/stats.ts";
import { applyDestinedDeathDebuff, applyStatusBuildup } from "../core/statusEffects.ts";
import { addDefeatedBoss } from "../core/storage.ts";
import { StatusEffectType } from "../../definitions/weapons.ts";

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
  lastSpecialTick: number;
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
  statusEffect?: { type: StatusEffectType; amount: number };
  hitPlayerIds: Set<string>;
  targetPlayerId?: string;
}

const bossStates = new Map<string, BossState>();
const bossCombatants = new Map<string, Set<string>>();
const activeEffects: ActiveProjectile[] = [];
const dodgeNoticeCooldown = new Map<string, number>();

let maleniaHitHookRegistered = false;
let suppressMaleniaHitHeal = false;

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

function healEntity(entity: Entity, amount: number): void {
  if (!isAlive(entity) || amount <= 0) return;
  try {
    const hp = entity.getComponent("minecraft:health");
    if (!hp) return;
    const next = Math.min(hp.effectiveMax, hp.currentValue + amount);
    if (next > hp.currentValue) {
      hp.setCurrentValue(next);
    }
  } catch {
    // 無視
  }
}

function ensureMaleniaHitHook(): void {
  if (maleniaHitHookRegistered) return;
  maleniaHitHookRegistered = true;
  try {
    world.afterEvents.entityHitEntity.subscribe((ev) => {
      if (suppressMaleniaHitHeal) return;
      const { damagingEntity, hitEntity } = ev;
      if (!damagingEntity?.isValid || damagingEntity.typeId !== "elden:malenia") return;
      if (!(hitEntity instanceof Player) || !isAlive(hitEntity)) return;
      if (isPlayerInvulnerable(hitEntity)) return;
      healEntity(damagingEntity, 14);
      safeParticle(damagingEntity.dimension, "elden:blood_slash", {
        x: damagingEntity.location.x,
        y: damagingEntity.location.y + 1.4,
        z: damagingEntity.location.z,
      });
    });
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
  options?: {
    destinedDeath?: boolean;
    statusEffect?: { type: StatusEffectType; amount: number };
    maleniaLifesteal?: number;
  }
): boolean {
  if (!isAlive(player)) return false;
  if (isPlayerInvulnerable(player)) {
    notifyDodgeSuccess(player);
    return false;
  }
  try {
    suppressMaleniaHitHeal = true;
    const hit = player.applyDamage(amount, { cause, damagingEntity: attacker });
    if (hit) {
      if (options?.destinedDeath) {
        applyDestinedDeathDebuff(player);
      }
      if (options?.statusEffect) {
        applyStatusBuildup(player, options.statusEffect.type, options.statusEffect.amount, attacker);
      }
      if (attacker && attacker.isValid && attacker.typeId === "elden:malenia") {
        healEntity(attacker, options?.maleniaLifesteal ?? 14);
      }
    }
    return hit;
  } catch {
    return false;
  } finally {
    suppressMaleniaHitHeal = false;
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
      lastSpecialTick: now - 400,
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
    startOffsetY?: number;
    applyDestinedDeath?: boolean;
    statusEffect?: { type: StatusEffectType; amount: number };
  }
): void {
  const startPos: Vector3 = {
    x: boss.location.x,
    y: boss.location.y + (options.startOffsetY ?? 1.6),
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
    statusEffect: options.statusEffect,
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
  options?: {
    destinedDeath?: boolean;
    statusEffect?: { type: StatusEffectType; amount: number };
    maleniaLifesteal?: number;
  }
): void {
  const players = getAlivePlayersNear(boss.dimension, center, radius);
  for (const p of players) {
    if (!tryDamagePlayer(p, damage, cause, boss, options)) continue;
    const dir = normalizeXZ(p.location.x - center.x, p.location.z - center.z);
    try {
      p.applyKnockback({ x: dir.x * knockbackForce, z: dir.z * knockbackForce }, verticalForce);
    } catch {
      // 無視
    }
  }
}

function findSafeLocationNear(dimension: Dimension, center: Vector3, minDist: number, maxDist: number): Vector3 | null {
  for (let attempt = 0; attempt < 10; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * Math.max(0.5, maxDist - minDist);
    const tx = Math.floor(center.x + Math.cos(angle) * dist) + 0.5;
    const tz = Math.floor(center.z + Math.sin(angle) * dist) + 0.5;
    for (let dy = 4; dy >= -4; dy--) {
      const ty = Math.floor(center.y) + dy;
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
        // チャンク未ロード等は次候補へ
      }
    }
  }
  return null;
}

function findSafeGroundAt(dimension: Dimension, pos: Vector3): Vector3 {
  const tx = Math.floor(pos.x) + 0.5;
  const tz = Math.floor(pos.z) + 0.5;
  for (let dy = 4; dy >= -6; dy--) {
    const ty = Math.floor(pos.y) + dy;
    try {
      const below = dimension.getBlock({ x: tx, y: ty - 1, z: tz });
      const b0 = dimension.getBlock({ x: tx, y: ty, z: tz });
      const b1 = dimension.getBlock({ x: tx, y: ty + 1, z: tz });
      const b2 = dimension.getBlock({ x: tx, y: ty + 2, z: tz });
      if (below && !below.isAir && b0 && b1 && b2 && (b0.isAir || b0.isLiquid) && b1.isAir && b2.isAir) {
        return { x: tx, y: ty, z: tz };
      }
    } catch {
      // 無視
    }
  }
  return pos;
}

function spawnRingParticles(dimension: Dimension, center: Vector3, radius: number, count: number, particleId: string, yOffset = 0.4): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count;
    safeParticle(dimension, particleId, {
      x: center.x + Math.cos(a) * radius,
      y: center.y + yOffset,
      z: center.z + Math.sin(a) * radius,
    });
  }
}

function notifyActionBar(players: Player[], text: string): void {
  for (const p of players) {
    try {
      p.onScreenDisplay.setActionBar(text);
    } catch {
      // 無視
    }
  }
}

// ==========================================
// 1. ツリーガード (elden:tree_sentinel)
// ==========================================
function tickTreeSentinelAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    const loc = { x: boss.location.x, y: boss.location.y + 1.5, z: boss.location.z };
    safeSound(boss.dimension, "beacon.activate", loc, 1.1, 1.2);
    safeParticle(boss.dimension, "elden:golden_wave", loc);
    for (const p of nearbyPlayers) {
      p.sendMessage("§6§l[ツリーガード] §r§e黄金の騎士が聖樹の加護を解放した！");
    }
  }

  if (state.actionState === "telegraph") {
    safeParticle(boss.dimension, "elden:golden_wave", { x: boss.location.x, y: boss.location.y + 1.1, z: boss.location.z });
    if (now < state.actionUntilTick) return;

    // 大盾衝撃波
    const center = boss.location;
    safeSound(boss.dimension, "random.explode", center, 0.85, 1.15);
    safeParticle(boss.dimension, "elden:shockwave_dust", { x: center.x, y: center.y + 0.3, z: center.z });
    spawnRingParticles(boss.dimension, center, 3.4, 6, "elden:shockwave_dust", 0.3);
    spawnRingParticles(boss.dimension, center, 4.2, 6, "elden:golden_wave", 0.7);
    areaDamageWithKnockback(boss, center, 6.5, 12, EntityDamageCause.entityAttack, 1.55, 0.46);

    state.actionState = "idle";
    state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 58);
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "mounted_charge") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.85, z: dir.z * 1.85 }, 0.14);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.horse.gallop", boss.location, 1.1, 1.1);
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 0.9, 1.0);
      safeParticle(boss.dimension, "elden:shockwave_dust", {
        x: boss.location.x + dir.x * 1.6,
        y: boss.location.y + 0.4,
        z: boss.location.z + dir.z * 1.6,
      });
      safeParticle(boss.dimension, "elden:slash_arc_gold", {
        x: boss.location.x + dir.x * 1.9,
        y: boss.location.y + 1.5,
        z: boss.location.z + dir.z * 1.9,
      });
      areaDamageWithKnockback(boss, boss.location, 4.4, 11, EntityDamageCause.entityAttack, 1.25, 0.3);
    } else if (state.pendingSkill === "golden_halberd_waves") {
      const offsets = [-0.24, 0, 0.24];
      safeSound(boss.dimension, "beacon.power", boss.location, 1.4, 0.9);
      for (const off of offsets) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:golden_wave",
          secondaryParticle: "elden:shockwave_dust",
          speed: 4.0,
          damage: 9,
          hitRadius: 1.75,
          lifeTicks: 30,
          yawOffsetRad: off,
        });
      }
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 40 : 56);
    } else {
      state.nextComboTick = now + 12;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const roll = state.patternIndex % (state.phase === 2 ? 3 : 2);
  state.patternIndex += 1;

  if (roll === 0) {
    // 高速騎馬突進 2連
    state.actionState = "combo";
    state.pendingSkill = "mounted_charge";
    state.comboRemaining = 2;
    state.nextComboTick = now;
  } else if (roll === 1) {
    // 大盾衝撃波
    state.actionState = "telegraph";
    state.pendingSkill = "shield_slam";
    state.actionUntilTick = now + 20;
    safeSound(boss.dimension, "mob.irongolem.hit", boss.location, 0.8, 1.1);
    notifyActionBar(nearbyPlayers, "§6⚠ ツリーガードが大盾を構えた！（1秒後に衝撃波）");
  } else {
    // 第2形態: 黄金ハルバード扇状衝撃波
    state.actionState = "combo";
    state.pendingSkill = "golden_halberd_waves";
    state.comboRemaining = 1;
    state.nextComboTick = now;
  }
}

// ==========================================
// 2. 忌み鬼、マルギット (elden:margit)
// ==========================================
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
    spawnRingParticles(boss.dimension, impactCenter, 2.8, 4, "elden:shockwave_dust", 0.25);
    safeParticle(boss.dimension, "elden:elden_stars", { x: impactCenter.x, y: impactCenter.y + 0.8, z: impactCenter.z });
    safeParticle(boss.dimension, "elden:gravity_wave", { x: impactCenter.x, y: impactCenter.y + 0.5, z: impactCenter.z });
    areaDamageWithKnockback(boss, impactCenter, 5.5, 12, EntityDamageCause.entityAttack, 1.5, 0.45);

    state.actionState = "idle";
    state.cooldownUntilTick = now + (state.phase === 2 ? 44 : 62);
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "light_daggers") {
      safeSound(boss.dimension, "random.bow", boss.location, 1.4, 0.9);
      const offsets = state.phase === 2 ? [-0.14, 0, 0.14] : [0];
      for (const off of offsets) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:grace_guidance",
          speed: 4.5,
          damage: state.phase === 2 ? 7 : 8,
          hitRadius: 1.5,
          lifeTicks: 32,
          yawOffsetRad: off,
        });
      }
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
      state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 60);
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
    state.actionState = "combo";
    state.pendingSkill = "light_daggers";
    state.comboRemaining = 3;
    state.nextComboTick = now;
  } else if (roll === 1 || state.phase === 1) {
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
    notifyActionBar(nearbyPlayers, "§e⚠ マルギットが光のハンマーを振り上げた！（1秒後に衝撃波）");
  } else {
    state.actionState = "combo";
    state.pendingSkill = "light_sword_combo";
    state.comboRemaining = 3;
    state.nextComboTick = now;
  }
}

// ==========================================
// 3. 星砕きのラダーン (elden:radahn)
// ==========================================
function tickRadahnAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    // 第2形態突入と同時に「メテオダイブ」を発動
    state.actionState = "telegraph";
    state.pendingSkill = "meteor_dive";
    state.targetPos = findSafeGroundAt(boss.dimension, target.location);
    state.actionUntilTick = now + 40; // 2.0秒後
    state.lastSpecialTick = now;

    try {
      boss.applyKnockback({ x: 0, z: 0 }, 1.5);
      boss.teleport({
        x: boss.location.x,
        y: Math.min(boss.dimension.heightRange.max - 8, boss.location.y + 18),
        z: boss.location.z,
      });
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.enderdragon.growl", boss.location, 0.75, 1.4);
    safeParticle(boss.dimension, "elden:gravity_wave", boss.location);
    for (const p of nearbyPlayers) {
      p.sendMessage("§c§l[星砕きのラダーン] §r§6星砕きが空へと消えた――『メテオダイブ』が来る！");
    }
    notifyActionBar(nearbyPlayers, "§c§l⚠ ラダーン「メテオダイブ」接近！（2秒後に大落下爆発）");
    return;
  }

  if (state.actionState === "telegraph") {
    if (state.pendingSkill === "meteor_dive") {
      const dropPos = state.targetPos ?? state.arenaOrigin;
      safeParticle(boss.dimension, "elden:blasphemous_flame", { x: dropPos.x, y: dropPos.y + 0.6, z: dropPos.z });
      safeParticle(boss.dimension, "elden:gravity_ring", { x: dropPos.x, y: dropPos.y + 0.4, z: dropPos.z });
      if (now < state.actionUntilTick) return;

      const safeDrop = findSafeGroundAt(boss.dimension, dropPos);
      try {
        boss.teleport(safeDrop, { facingLocation: target.location });
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "random.explode", safeDrop, 0.6, 1.5);
      safeSound(boss.dimension, "mob.wither.spawn", safeDrop, 0.7, 1.2);
      safeParticle(boss.dimension, "elden:blasphemous_flame", { x: safeDrop.x, y: safeDrop.y + 1.2, z: safeDrop.z });
      safeParticle(boss.dimension, "elden:gravity_wave", { x: safeDrop.x, y: safeDrop.y + 1.0, z: safeDrop.z });
      spawnRingParticles(boss.dimension, safeDrop, 4.5, 8, "elden:blasphemous_flame", 0.6);
      spawnRingParticles(boss.dimension, safeDrop, 6.2, 8, "elden:shockwave_dust", 0.35);
      spawnRingParticles(boss.dimension, safeDrop, 3.2, 6, "elden:gravity_ring", 0.8);
      areaDamageWithKnockback(boss, safeDrop, 9.5, 18, EntityDamageCause.magic, 1.9, 0.62);

      state.actionState = "idle";
      state.cooldownUntilTick = now + 64;
      return;
    }

    if (state.pendingSkill === "starcaller_pull") {
      safeParticle(boss.dimension, "elden:gravity_ring", { x: boss.location.x, y: boss.location.y + 1.2, z: boss.location.z });
      if (now < state.actionUntilTick) return;

      // 重力引き寄せ実行 → 0.5秒後に重力爆発コンボへ
      safeSound(boss.dimension, "beacon.deactivate", boss.location, 0.7, 1.3);
      safeParticle(boss.dimension, "elden:gravity_wave", { x: boss.location.x, y: boss.location.y + 1.0, z: boss.location.z });
      const pullTargets = getAlivePlayersNear(boss.dimension, boss.location, 13);
      for (const p of pullTargets) {
        if (isPlayerInvulnerable(p)) {
          notifyDodgeSuccess(p);
          continue;
        }
        const dirToBoss = normalizeXZ(boss.location.x - p.location.x, boss.location.z - p.location.z);
        try {
          p.applyKnockback({ x: dirToBoss.x * 1.45, z: dirToBoss.z * 1.45 }, 0.35);
        } catch {
          // 無視
        }
      }

      state.actionState = "combo";
      state.pendingSkill = "starcaller_slam";
      state.comboRemaining = 1;
      state.nextComboTick = now + 10;
      return;
    }
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "starcaller_slam") {
      safeSound(boss.dimension, "random.explode", boss.location, 0.8, 1.2);
      safeParticle(boss.dimension, "elden:gravity_wave", { x: boss.location.x, y: boss.location.y + 1.0, z: boss.location.z });
      spawnRingParticles(boss.dimension, boss.location, 4.0, 8, "elden:gravity_ring", 0.5);
      spawnRingParticles(boss.dimension, boss.location, 5.2, 6, "elden:shockwave_dust", 0.3);
      areaDamageWithKnockback(boss, boss.location, 6.8, 14, EntityDamageCause.magic, 1.65, 0.55);
    } else if (state.pendingSkill === "gravity_bolts") {
      safeSound(boss.dimension, "mob.shulker.shoot", boss.location, 0.8, 1.1);
      const offsets = [-0.22, 0, 0.22];
      for (const off of offsets) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:gravity_wave",
          secondaryParticle: "elden:gravity_ring",
          speed: 4.3,
          damage: 11,
          hitRadius: 1.8,
          lifeTicks: 34,
          yawOffsetRad: off,
        });
      }
    } else if (state.pendingSkill === "starscourge_rush") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.45, z: dir.z * 1.45 }, 0.14);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 0.7, 1.2);
      safeParticle(boss.dimension, "elden:slash_arc_crimson", {
        x: boss.location.x + dir.x * 1.8,
        y: boss.location.y + 1.6,
        z: boss.location.z + dir.z * 1.8,
      });
      safeParticle(boss.dimension, "elden:shockwave_dust", boss.location);
      areaDamageWithKnockback(boss, boss.location, 4.8, 13, EntityDamageCause.entityAttack, 1.3, 0.32);
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 44 : 58);
    } else {
      state.nextComboTick = now + 10;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  // 第2形態かつ前回メテオから時間が経っていれば確率でメテオダイブ再発動
  if (state.phase === 2 && now - state.lastSpecialTick >= 320 && state.patternIndex % 4 === 3) {
    state.patternIndex += 1;
    state.actionState = "telegraph";
    state.pendingSkill = "meteor_dive";
    state.targetPos = findSafeGroundAt(boss.dimension, target.location);
    state.actionUntilTick = now + 40;
    state.lastSpecialTick = now;
    try {
      boss.teleport({
        x: boss.location.x,
        y: Math.min(boss.dimension.heightRange.max - 8, boss.location.y + 18),
        z: boss.location.z,
      });
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.enderdragon.growl", boss.location, 0.75, 1.3);
    notifyActionBar(nearbyPlayers, "§c§l⚠ ラダーンが再び空へ舞い上がった！（2秒後にメテオダイブ）");
    return;
  }

  const roll = state.patternIndex % 3;
  state.patternIndex += 1;

  if (roll === 0) {
    state.actionState = "telegraph";
    state.pendingSkill = "starcaller_pull";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "beacon.ambient", boss.location, 0.7, 1.2);
    notifyActionBar(nearbyPlayers, "§5⚠ ラダーンが「星呼び」で引き寄せようとしている！");
  } else if (roll === 1) {
    state.actionState = "combo";
    state.pendingSkill = "gravity_bolts";
    state.comboRemaining = state.phase === 2 ? 2 : 1;
    state.nextComboTick = now;
  } else {
    state.actionState = "combo";
    state.pendingSkill = "starscourge_rush";
    state.comboRemaining = 2;
    state.nextComboTick = now;
  }
}

// ==========================================
// 4. 血の君主、モーグ (elden:mohg)
// ==========================================
function tickMohgAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    state.actionState = "combo";
    state.pendingSkill = "nihil_ritual";
    state.comboRemaining = 3;
    state.nextComboTick = now;
    state.lastSpecialTick = now;
    safeSound(boss.dimension, "mob.wither.spawn", boss.location, 0.7, 1.3);
    for (const p of nearbyPlayers) {
      p.sendMessage("§4§l[血の君主、モーグ] §r§c「ウヌス……ドゥオ……『ニーヒル！！』」");
    }
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "nihil_ritual") {
      const stepNum = 4 - state.comboRemaining; // 1, 2, 3
      const chant = stepNum === 1 ? "ウヌス……！" : stepNum === 2 ? "ドゥオ……！" : "ニーヒル！！";
      notifyActionBar(nearbyPlayers, `§4§l[血授の儀] §c${chant}（周囲10m血授爆発）`);

      const center = boss.location;
      safeSound(boss.dimension, "random.explode", center, 0.75 + stepNum * 0.1, 1.25);
      safeSound(boss.dimension, "mob.blaze.shoot", center, 0.7, 1.1);
      safeParticle(boss.dimension, "elden:bloodboon_ring", { x: center.x, y: center.y + 1.0, z: center.z });
      safeParticle(boss.dimension, "elden:blood_slash", { x: center.x, y: center.y + 1.5, z: center.z });
      spawnRingParticles(boss.dimension, center, 4.5, 8, "elden:bloodboon_ring", 0.8);
      spawnRingParticles(boss.dimension, center, 8.0, 8, "elden:blood_slash", 0.6);

      areaDamageWithKnockback(boss, center, 10.0, 12, EntityDamageCause.magic, 1.1, 0.25, {
        statusEffect: { type: "bleed", amount: 42 },
      });

      // モーグ自身のHP回復（各段約7%、3段で計21%）
      const maxHp = hpComp ? hpComp.effectiveMax : 620;
      healEntity(boss, Math.round(maxHp * 0.07));

      state.comboRemaining -= 1;
      if (state.comboRemaining <= 0) {
        state.actionState = "idle";
        state.cooldownUntilTick = now + 52;
      } else {
        state.nextComboTick = now + 20;
      }
      return;
    }

    if (state.pendingSkill === "blood_flame_scatter") {
      safeSound(boss.dimension, "mob.blaze.shoot", boss.location, 0.9, 1.0);
      safeParticle(boss.dimension, "elden:bloodboon_ring", { x: boss.location.x, y: boss.location.y + 1.4, z: boss.location.z });
      const offsets = [-0.28, 0, 0.28];
      for (const off of offsets) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:blood_slash",
          secondaryParticle: "elden:bloodboon_ring",
          speed: 3.8,
          damage: 10,
          hitRadius: 1.85,
          lifeTicks: 32,
          yawOffsetRad: off,
          statusEffect: { type: "bleed", amount: 28 },
        });
      }
    } else if (state.pendingSkill === "blood_trident_thrust") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.45, z: dir.z * 1.45 }, 0.12);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 0.85, 1.1);
      safeParticle(boss.dimension, "elden:slash_arc_crimson", {
        x: boss.location.x + dir.x * 1.9,
        y: boss.location.y + 1.4,
        z: boss.location.z + dir.z * 1.9,
      });
      safeParticle(boss.dimension, "elden:blood_slash", boss.location);
      areaDamageWithKnockback(boss, boss.location, 4.6, 12, EntityDamageCause.entityAttack, 1.15, 0.25, {
        statusEffect: { type: "bleed", amount: 30 },
      });
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 58);
    } else {
      state.nextComboTick = now + 10;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  // 第2形態で長時間の間隔が空いていれば小規模再儀式
  if (state.phase === 2 && now - state.lastSpecialTick >= 440 && state.patternIndex % 4 === 3) {
    state.patternIndex += 1;
    state.actionState = "combo";
    state.pendingSkill = "nihil_ritual";
    state.comboRemaining = 3;
    state.nextComboTick = now;
    state.lastSpecialTick = now;
    return;
  }

  const roll = state.patternIndex % 2;
  state.patternIndex += 1;

  if (roll === 0) {
    state.actionState = "combo";
    state.pendingSkill = "blood_flame_scatter";
    state.comboRemaining = state.phase === 2 ? 3 : 2;
    state.nextComboTick = now;
  } else {
    state.actionState = "combo";
    state.pendingSkill = "blood_trident_thrust";
    state.comboRemaining = 2;
    state.nextComboTick = now;
  }
}

// ==========================================
// 5. 最初の王、ゴッドフレイ / ホーラ・ルー (elden:godfrey)
// ==========================================
function tickGodfreyAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    try {
      boss.addEffect("speed", 20 * 600, { amplifier: 1, showParticles: false });
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.ravager.roar", boss.location, 0.75, 1.4);
    safeParticle(boss.dimension, "elden:earthshaker_wave", boss.location);
    spawnRingParticles(boss.dimension, boss.location, 4.5, 8, "elden:earthshaker_wave", 0.4);
    areaDamageWithKnockback(boss, boss.location, 7.5, 12, EntityDamageCause.entityAttack, 1.8, 0.55);
    for (const p of nearbyPlayers) {
      p.sendMessage("§c§l[戦士ホーラ・ルー] §r§e「……我が名はホーラ・ルー！ 戦士ぞ！」");
    }
    state.cooldownUntilTick = now + 24;
    return;
  }

  if (state.actionState === "telegraph") {
    safeParticle(boss.dimension, "elden:earthshaker_wave", { x: boss.location.x, y: boss.location.y + 0.5, z: boss.location.z });
    if (now < state.actionUntilTick) return;

    // 連続地割れスタート
    state.actionState = "combo";
    state.pendingSkill = "earthshaker_chain";
    state.comboRemaining = state.phase === 2 ? 4 : 3;
    state.nextComboTick = now;
    return;
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "earthshaker_chain") {
      const waveIdx = (state.phase === 2 ? 4 : 3) - state.comboRemaining;
      const waveRadius = 4.2 + waveIdx * 2.1;
      safeSound(boss.dimension, "random.explode", boss.location, 0.85, 1.15);
      safeParticle(boss.dimension, "elden:earthshaker_wave", boss.location);
      spawnRingParticles(boss.dimension, boss.location, waveRadius, 8, "elden:earthshaker_wave", 0.35);
      spawnRingParticles(boss.dimension, boss.location, waveRadius * 0.8, 6, "elden:shockwave_dust", 0.25);
      areaDamageWithKnockback(boss, boss.location, waveRadius + 1.5, 13, EntityDamageCause.entityAttack, 1.5, 0.52);
    } else if (state.pendingSkill === "axe_sweep") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.25, z: dir.z * 1.25 }, 0.12);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 0.65, 1.3);
      safeParticle(boss.dimension, "elden:slash_arc_gold", {
        x: boss.location.x + dir.x * 2.0,
        y: boss.location.y + 1.5,
        z: boss.location.z + dir.z * 2.0,
      });
      safeParticle(boss.dimension, "elden:shockwave_dust", boss.location);
      areaDamageWithKnockback(boss, boss.location, 5.2, 14, EntityDamageCause.entityAttack, 1.45, 0.36);
    } else if (state.pendingSkill === "hoarah_loux_leap_slam") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.75, z: dir.z * 1.75 }, 0.45);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "random.explode", boss.location, 0.9, 1.2);
      safeParticle(boss.dimension, "elden:earthshaker_wave", boss.location);
      safeParticle(boss.dimension, "elden:shockwave_dust", boss.location);
      spawnRingParticles(boss.dimension, boss.location, 3.8, 6, "elden:earthshaker_wave", 0.35);
      areaDamageWithKnockback(boss, boss.location, 5.8, 15, EntityDamageCause.entityAttack, 1.65, 0.58);
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 38 : 54);
    } else {
      state.nextComboTick = now + (state.pendingSkill === "hoarah_loux_leap_slam" ? 12 : 9);
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const roll = state.patternIndex % (state.phase === 2 ? 3 : 2);
  state.patternIndex += 1;

  if (state.phase === 2 && roll === 2) {
    // ホーラ・ルー連続跳躍叩きつけ
    state.actionState = "combo";
    state.pendingSkill = "hoarah_loux_leap_slam";
    state.comboRemaining = 3;
    state.nextComboTick = now;
    notifyActionBar(nearbyPlayers, "§c⚠ ホーラ・ルーが怒涛の連続跳躍叩きつけを放つ！");
  } else if (roll === 0) {
    state.actionState = "combo";
    state.pendingSkill = "axe_sweep";
    state.comboRemaining = 2;
    state.nextComboTick = now;
  } else {
    state.actionState = "telegraph";
    state.pendingSkill = "earthshaker_prep";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "mob.ravager.roar", boss.location, 0.85, 1.1);
    notifyActionBar(nearbyPlayers, "§6⚠ ゴッドフレイが王斧を大地に叩きつける！（連続地割れ）");
  }
}

// ==========================================
// 6. 黒き剣のマリケス (elden:maliketh)
// ==========================================
function tickMalikethAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    safeSound(boss.dimension, "mob.wither.spawn", boss.location, 0.85, 1.3);
    safeParticle(boss.dimension, "elden:destined_death", { x: boss.location.x, y: boss.location.y + 1.4, z: boss.location.z });
    for (const p of nearbyPlayers) {
      p.sendMessage("§4§l[黒き剣のマリケス] §r§c「おお、死よ……再び我が刃に宿れ！」");
    }
  }

  if (state.actionState === "telegraph") {
    safeParticle(boss.dimension, "elden:destined_death", {
      x: boss.location.x,
      y: boss.location.y + 1.2,
      z: boss.location.z,
    });
    if (now < state.actionUntilTick) return;

    const center = boss.location;
    safeSound(boss.dimension, "random.explode", center, 0.75, 1.25);
    safeSound(boss.dimension, "mob.wither.shoot", center, 0.8, 1.0);
    safeParticle(boss.dimension, "elden:destined_death", { x: center.x, y: center.y + 1.0, z: center.z });
    spawnRingParticles(boss.dimension, center, 3.8, 6, "elden:destined_death", 0.8);
    areaDamageWithKnockback(boss, center, 7.0, 14, EntityDamageCause.magic, 1.6, 0.45, {
      destinedDeath: true,
    });

    state.actionState = "idle";
    state.cooldownUntilTick = now + (state.phase === 2 ? 40 : 52);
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
      const offsets = state.phase === 2 ? [-0.15, 0, 0.15] : [0];
      for (const off of offsets) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:slash_arc_destined",
          secondaryParticle: "elden:destined_death",
          speed: 4.9,
          damage: state.phase === 2 ? 10 : 11,
          hitRadius: 1.75,
          lifeTicks: 32,
          yawOffsetRad: off,
          applyDestinedDeath: true,
        });
      }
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
      areaDamageWithKnockback(boss, boss.location, 4.5, 13, EntityDamageCause.entityAttack, 1.1, 0.28, {
        destinedDeath: true,
      });
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 38 : 48);
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const roll = state.patternIndex % 3;
  state.patternIndex += 1;

  if (roll === 0) {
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
    state.actionState = "telegraph";
    state.pendingSkill = "destined_death_explosion";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "mob.wither.ambient", boss.location, 0.7, 1.1);
    notifyActionBar(nearbyPlayers, "§4⚠ マリケスが「運命の死」を解き放つ！");
  } else {
    state.actionState = "combo";
    state.pendingSkill = "black_blade_rush";
    state.comboRemaining = state.phase === 2 ? 3 : 2;
    state.nextComboTick = now;
  }
}

// ==========================================
// 7. 竜王プラキドサクス (elden:placidusax)
// ==========================================
function tickPlacidusaxAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    safeSound(boss.dimension, "mob.enderdragon.growl", boss.location, 0.7, 1.4);
    safeParticle(boss.dimension, "elden:thundercloud_dash", boss.location);
    safeParticle(boss.dimension, "elden:red_lightning", boss.location);
    for (const p of nearbyPlayers) {
      p.sendMessage("§c§l[竜王プラキドサクス] §r§e時の嵐が荒れ狂い、古竜王が赤雷の雲を纏う！");
    }
  }

  if (state.actionState === "telegraph") {
    if (state.pendingSkill === "thundercloud_warp") {
      safeParticle(boss.dimension, "elden:thundercloud_dash", { x: boss.location.x, y: boss.location.y + 1.4, z: boss.location.z });
      if (now < state.actionUntilTick) return;

      const dest = findSafeLocationNear(boss.dimension, target.location, 3.0, 5.5) ?? findSafeGroundAt(boss.dimension, target.location);
      safeParticle(boss.dimension, "elden:thundercloud_dash", boss.location);
      try {
        boss.teleport(dest, { facingLocation: target.location });
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "ambient.weather.thunder", dest, 1.0, 1.4);
      safeSound(boss.dimension, "random.explode", dest, 0.85, 1.2);
      safeParticle(boss.dimension, "elden:thundercloud_dash", { x: dest.x, y: dest.y + 1.2, z: dest.z });
      safeParticle(boss.dimension, "elden:red_lightning", { x: dest.x, y: dest.y + 1.4, z: dest.z });
      spawnRingParticles(boss.dimension, dest, 4.5, 8, "elden:red_lightning", 0.7);
      areaDamageWithKnockback(boss, dest, 7.2, 16, EntityDamageCause.magic, 1.6, 0.45);

      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 56);
      return;
    }

    if (state.pendingSkill === "twin_head_laser_prep") {
      safeParticle(boss.dimension, "elden:blasphemous_flame", { x: boss.location.x, y: boss.location.y + 2.2, z: boss.location.z });
      safeParticle(boss.dimension, "elden:red_lightning", { x: boss.location.x, y: boss.location.y + 2.2, z: boss.location.z });
      if (now < state.actionUntilTick) return;

      state.actionState = "combo";
      state.pendingSkill = "twin_head_laser";
      state.comboRemaining = state.phase === 2 ? 7 : 5;
      state.nextComboTick = now;
      return;
    }
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "twin_head_laser") {
      const idx = (state.phase === 2 ? 7 : 5) - state.comboRemaining;
      const sweepOffset = Math.sin(idx * 0.65) * 0.28;
      safeSound(boss.dimension, "mob.enderdragon.shoot", boss.location, 1.1, 1.0);
      spawnLinearBolt(boss, target.location, {
        particle: "elden:blasphemous_flame",
        secondaryParticle: "elden:red_lightning",
        speed: 5.2,
        damage: 11,
        hitRadius: 1.9,
        lifeTicks: 30,
        yawOffsetRad: sweepOffset - 0.08,
        startOffsetY: 2.2,
      });
      spawnLinearBolt(boss, target.location, {
        particle: "elden:red_lightning",
        secondaryParticle: "elden:blasphemous_flame",
        speed: 5.2,
        damage: 11,
        hitRadius: 1.9,
        lifeTicks: 30,
        yawOffsetRad: sweepOffset + 0.08,
        startOffsetY: 2.2,
      });
    } else if (state.pendingSkill === "red_lightning_sweep") {
      safeSound(boss.dimension, "ambient.weather.thunder", boss.location, 1.2, 1.2);
      const center = boss.location;
      spawnRingParticles(boss.dimension, center, 4.8, 8, "elden:red_lightning", 0.8);
      spawnRingParticles(boss.dimension, center, 6.2, 6, "elden:shockwave_dust", 0.35);
      areaDamageWithKnockback(boss, center, 7.5, 14, EntityDamageCause.magic, 1.35, 0.35);
      for (const off of [-0.35, 0, 0.35]) {
        spawnLinearBolt(boss, target.location, {
          particle: "elden:red_lightning",
          speed: 4.5,
          damage: 10,
          hitRadius: 1.7,
          lifeTicks: 26,
          yawOffsetRad: off,
        });
      }
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 58);
    } else {
      state.nextComboTick = now + (state.pendingSkill === "twin_head_laser" ? 4 : 12);
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  const roll = state.patternIndex % 3;
  state.patternIndex += 1;

  if (roll === 0) {
    state.actionState = "combo";
    state.pendingSkill = "red_lightning_sweep";
    state.comboRemaining = state.phase === 2 ? 2 : 1;
    state.nextComboTick = now;
  } else if (roll === 1) {
    state.actionState = "telegraph";
    state.pendingSkill = "thundercloud_warp";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "beacon.deactivate", boss.location, 0.8, 1.2);
    notifyActionBar(nearbyPlayers, "§c⚠ プラキドサクスが雷雲ワープ強襲を仕掛けた！");
  } else {
    state.actionState = "telegraph";
    state.pendingSkill = "twin_head_laser_prep";
    state.actionUntilTick = now + 16;
    safeSound(boss.dimension, "mob.ghast.charge", boss.location, 0.8, 1.2);
    notifyActionBar(nearbyPlayers, "§6⚠ プラキドサクスの双頭が黄金炎＆赤雷レーザーを収束！");
  }
}

// ==========================================
// 8. ミケラの刃、マレニア (elden:malenia)
// ==========================================
function tickMaleniaAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    // 第2形態「腐敗の女神」覚醒 & 「朱いエオニア」即発動
    state.actionState = "telegraph";
    state.pendingSkill = "scarlet_aeonia";
    state.targetPos = findSafeGroundAt(boss.dimension, target.location);
    state.actionUntilTick = now + 28; // 1.4秒後着弾
    state.lastSpecialTick = now;
    try {
      boss.applyKnockback({ x: 0, z: 0 }, 1.0);
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.wither.spawn", boss.location, 1.1, 1.2);
    safeParticle(boss.dimension, "elden:rot_blossom", boss.location);
    for (const p of nearbyPlayers) {
      p.sendMessage("§d§l[腐敗の女神、マレニア] §r§c「……今、真の腐敗を見よ――『朱いエオニア』！」");
    }
    notifyActionBar(nearbyPlayers, "§4§l⚠ 腐敗の女神が「朱いエオニア」を咲かせる！（離脱せよ）");
    return;
  }

  if (state.actionState === "telegraph") {
    if (state.pendingSkill === "scarlet_aeonia") {
      const bloomPos = state.targetPos ?? boss.location;
      safeParticle(boss.dimension, "elden:rot_blossom", { x: bloomPos.x, y: bloomPos.y + 0.8, z: bloomPos.z });
      safeParticle(boss.dimension, "elden:scarlet_aeonia", { x: bloomPos.x, y: bloomPos.y + 1.2, z: bloomPos.z });
      if (now < state.actionUntilTick) return;

      const landPos = findSafeGroundAt(boss.dimension, bloomPos);
      try {
        boss.teleport(landPos, { facingLocation: target.location });
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "random.explode", landPos, 0.7, 1.4);
      safeSound(boss.dimension, "mob.witch.ambient", landPos, 0.7, 1.2);
      safeParticle(boss.dimension, "elden:scarlet_aeonia", { x: landPos.x, y: landPos.y + 1.4, z: landPos.z });
      spawnRingParticles(boss.dimension, landPos, 4.0, 8, "elden:scarlet_aeonia", 1.0);
      spawnRingParticles(boss.dimension, landPos, 6.5, 8, "elden:rot_blossom", 0.7);
      spawnRingParticles(boss.dimension, landPos, 8.0, 8, "elden:rot_spore", 0.5);

      areaDamageWithKnockback(boss, landPos, 9.5, 16, EntityDamageCause.magic, 1.75, 0.52, {
        statusEffect: { type: "scarlet_rot", amount: 130 },
        maleniaLifesteal: 22,
      });

      state.actionState = "idle";
      state.cooldownUntilTick = now + 56;
      return;
    }

    if (state.pendingSkill === "waterfowl_prep") {
      safeParticle(boss.dimension, "elden:slash_arc_gold", { x: boss.location.x, y: boss.location.y + 1.6, z: boss.location.z });
      if (now < state.actionUntilTick) return;

      state.actionState = "combo";
      state.pendingSkill = "waterfowl_dance";
      state.comboRemaining = 3;
      state.nextComboTick = now;
      return;
    }
  }

  if (state.actionState === "combo") {
    if (now < state.nextComboTick) return;
    if (state.pendingSkill === "waterfowl_dance") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.9, z: dir.z * 1.9 }, 0.14);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 1.4, 1.2);
      safeSound(boss.dimension, "mob.phantom.flap", boss.location, 1.6, 0.9);
      for (let k = 0; k < 3; k++) {
        const a = (Math.PI * 2 * k) / 3;
        safeParticle(boss.dimension, "elden:slash_arc_gold", {
          x: boss.location.x + Math.cos(a) * 1.8,
          y: boss.location.y + 1.2,
          z: boss.location.z + Math.sin(a) * 1.8,
        });
      }
      areaDamageWithKnockback(boss, boss.location, 4.8, 10, EntityDamageCause.entityAttack, 0.85, 0.18, {
        statusEffect: { type: "bleed", amount: 24 },
        maleniaLifesteal: 12,
      });
    } else if (state.pendingSkill === "prosthetic_lunge") {
      const dir = normalizeXZ(target.location.x - boss.location.x, target.location.z - boss.location.z);
      try {
        boss.applyKnockback({ x: dir.x * 1.55, z: dir.z * 1.55 }, 0.12);
      } catch {
        // 無視
      }
      safeSound(boss.dimension, "mob.player.attack.crit", boss.location, 1.1, 1.15);
      safeParticle(boss.dimension, "elden:slash_arc_gold", {
        x: boss.location.x + dir.x * 1.8,
        y: boss.location.y + 1.3,
        z: boss.location.z + dir.z * 1.8,
      });
      if (state.phase === 2) {
        safeParticle(boss.dimension, "elden:rot_blossom", boss.location);
      }
      areaDamageWithKnockback(boss, boss.location, 4.2, 13, EntityDamageCause.entityAttack, 1.1, 0.24, {
        statusEffect: state.phase === 2 ? { type: "scarlet_rot", amount: 35 } : { type: "bleed", amount: 22 },
        maleniaLifesteal: 14,
      });
    }

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 38 : 50);
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  if (state.phase === 2 && now - state.lastSpecialTick >= 340 && state.patternIndex % 4 === 3) {
    state.patternIndex += 1;
    state.actionState = "telegraph";
    state.pendingSkill = "scarlet_aeonia";
    state.targetPos = findSafeGroundAt(boss.dimension, target.location);
    state.actionUntilTick = now + 28;
    state.lastSpecialTick = now;
    try {
      boss.applyKnockback({ x: 0, z: 0 }, 0.9);
    } catch {
      // 無視
    }
    notifyActionBar(nearbyPlayers, "§4§l⚠ マレニアが再び「朱いエオニア」を放つ！");
    return;
  }

  const roll = state.patternIndex % 2;
  state.patternIndex += 1;

  if (roll === 0) {
    state.actionState = "telegraph";
    state.pendingSkill = "waterfowl_prep";
    state.actionUntilTick = now + 16;
    try {
      boss.applyKnockback({ x: 0, z: 0 }, 0.72);
    } catch {
      // 無視
    }
    safeSound(boss.dimension, "mob.phantom.flap", boss.location, 1.4, 1.1);
    notifyActionBar(nearbyPlayers, "§e⚠ マレニアが「水鳥乱舞」の構え！（3連高速突進）");
  } else {
    state.actionState = "combo";
    state.pendingSkill = "prosthetic_lunge";
    state.comboRemaining = state.phase === 2 ? 2 : 1;
    state.nextComboTick = now;
  }
}

// ==========================================
// 9. エルデの獣 (elden:elden_beast)
// ==========================================
function tickEldenBeastAI(boss: Entity, state: BossState, target: Player, nearbyPlayers: Player[], now: number): void {
  const hpComp = boss.getComponent("minecraft:health");
  if (state.phase === 1 && hpComp && hpComp.currentValue <= hpComp.effectiveMax * 0.5) {
    state.phase = 2;
    safeSound(boss.dimension, "beacon.power", boss.location, 1.3, 1.3);
    safeParticle(boss.dimension, "elden:elden_stars", boss.location);
    for (const p of nearbyPlayers) {
      p.sendMessage("§e§l[エルデの獣] §r§6黄金律の化身が究極の光を放つ！");
    }
  }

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
      spawnRingParticles(boss.dimension, center, 4.5, 6, "elden:grace_guidance", 1.2);
      areaDamageWithKnockback(boss, center, 8.5, 16, EntityDamageCause.magic, 1.7, 0.5);
    } else if (state.pendingSkill === "golden_ring") {
      safeSound(boss.dimension, "beacon.power", boss.location, 1.4, 1.2);
      activeEffects.push({
        bossId: boss.id,
        dimensionId: boss.dimension.id,
        kind: "golden_ring",
        pos: { ...boss.location },
        vel: { x: 0, y: 0, z: 0 },
        speed: state.phase === 2 ? 3.5 : 3.2,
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
    state.cooldownUntilTick = now + (state.phase === 2 ? 42 : 52);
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
      speed: 4.9,
      damage: 13,
      hitRadius: 1.8,
      lifeTicks: 36,
      yawOffsetRad: offsets[idx] ?? 0,
    });

    state.comboRemaining -= 1;
    if (state.comboRemaining <= 0) {
      state.actionState = "idle";
      state.cooldownUntilTick = now + (state.phase === 2 ? 40 : 50);
    } else {
      state.nextComboTick = now + 8;
    }
    return;
  }

  if (now < state.cooldownUntilTick) return;

  if (now - state.lastWarpTick >= (state.phase === 2 ? 120 : 160)) {
    const safeLoc = findSafeLocationNear(boss.dimension, state.arenaOrigin, 10, 17);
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
    state.actionState = "combo";
    state.pendingSkill = "golden_sword_waves";
    state.comboRemaining = 4;
    state.nextComboTick = now;
  } else if (roll === 1) {
    state.actionState = "telegraph";
    state.pendingSkill = "nebula_explosion";
    state.actionUntilTick = now + 20;
    safeSound(boss.dimension, "beacon.ambient", boss.location, 0.8, 1.1);
    notifyActionBar(nearbyPlayers, "§e⚠ エルデの獣が黄金の星雲を凝縮している！");
  } else if (roll === 2) {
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
    state.actionState = "telegraph";
    state.pendingSkill = "golden_ring";
    state.actionUntilTick = now + 20;
    safeSound(boss.dimension, "note.chime", boss.location, 0.9, 1.2);
    notifyActionBar(nearbyPlayers, "§6⚠ 「黄金の輪」が広がる！（タイミングよくジャンプで回避）");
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
            {
              destinedDeath: eff.applyDestinedDeath,
              statusEffect: eff.statusEffect,
            }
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
        eff.vel = normalize3D(
          targetEntity.location.x - eff.pos.x,
          targetEntity.location.y + 1.0 - eff.pos.y,
          targetEntity.location.z - eff.pos.z
        );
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

function getBossAltarParticle(bossId: string): string {
  switch (bossId) {
    case "elden:maliketh":
      return "elden:destined_death";
    case "elden:mohg":
      return "elden:bloodboon_ring";
    case "elden:radahn":
      return "elden:gravity_wave";
    case "elden:godfrey":
      return "elden:earthshaker_wave";
    case "elden:placidusax":
      return "elden:red_lightning";
    case "elden:malenia":
      return "elden:rot_blossom";
    default:
      return "elden:elden_stars";
  }
}

function getBossVictoryTitle(bossId: string): string {
  switch (bossId) {
    case "elden:elden_beast":
      return "GOD SLAIN";
    case "elden:godfrey":
    case "elden:maliketh":
    case "elden:placidusax":
      return "LEGEND FELLED";
    case "elden:margit":
    case "elden:radahn":
    case "elden:mohg":
    case "elden:malenia":
      return "DEMIGOD FELLED";
    default:
      return "GREAT ENEMY FELLED";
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
    lastSpecialTick: now - 400,
  });

  const combatants = ensureCombatantsSet(boss.id);
  combatants.add(player.id);

  safeSound(block.dimension, "mob.wither.spawn", spawnLoc, 0.85, 1.2);
  safeParticle(block.dimension, getBossAltarParticle(bossId), spawnLoc);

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
 * 全9ボスのステートマシン AI を更新する（4 tick 毎呼び出し想定）。
 */
export function tickBossAI(): void {
  ensureMaleniaHitHook();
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

    // 体勢崩し中はボスの特殊攻撃・行動を即座に中断し、体勢崩し演出を優先
    if (isStanceBroken(boss)) {
      state.actionState = "idle";
      state.comboRemaining = 0;
      state.pendingSkill = "";
      state.cooldownUntilTick = Math.max(state.cooldownUntilTick, now + 10);
      continue;
    }

    const target = getClosestPlayer(nearbyPlayers, boss.location);
    if (!target) {
      state.actionState = "idle";
      continue;
    }

    switch (boss.typeId) {
      case "elden:tree_sentinel":
        tickTreeSentinelAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:margit":
        tickMargitAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:radahn":
        tickRadahnAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:mohg":
        tickMohgAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:godfrey":
        tickGodfreyAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:maliketh":
        tickMalikethAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:placidusax":
        tickPlacidusaxAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:malenia":
        tickMaleniaAI(boss, state, target, nearbyPlayers, now);
        break;
      case "elden:elden_beast":
        tickEldenBeastAI(boss, state, target, nearbyPlayers, now);
        break;
    }
  }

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

  const titleText = getBossVictoryTitle(deadEntity.typeId);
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
