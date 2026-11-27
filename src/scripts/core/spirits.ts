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
import { SPIRIT_ASHES, SpiritAshDefinition, SpiritAshId } from "../../definitions/items.ts";
import { ELDEN_MOBS, VANILLA_RUNE_TABLE } from "../../definitions/mobs.ts";
import { applyPoiseDamage } from "./critical.ts";
import { applyStatusBuildup, getDamageTakenMultiplier } from "./statusEffects.ts";
import {
  addOwnedSpirit,
  getOwnedSpirits,
  getSelectedSpirit,
  getSpiritLevel,
  setSelectedSpirit,
} from "./storage.ts";

const KEY_SPIRIT_OWNER = "elden:spirit_owner";
const KEY_SPIRIT_ID = "elden:spirit_id";
const KEY_SPIRIT_LEVEL = "elden:spirit_level";

const EXTRA_HOSTILE_VANILLA = new Set<string>([
  "minecraft:slime",
  "minecraft:magma_cube",
  "minecraft:ghast",
  "minecraft:phantom",
  "minecraft:silverfish",
  "minecraft:endermite",
  "minecraft:vex",
  "minecraft:shulker",
  "minecraft:guardian",
  "minecraft:elder_guardian",
  "minecraft:hoglin",
  "minecraft:zoglin",
]);

const activeSpiritsByOwner = new Map<string, string[]>();
const spiritAttackCooldown = new Map<string, number>();
const spiritRangedCooldown = new Map<string, number>();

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

function isEntityAlive(entity: Entity): boolean {
  if (!entity || !entity.isValid) return false;
  try {
    const hp = entity.getComponent("minecraft:health");
    return hp ? hp.currentValue > 0 : true;
  } catch {
    return false;
  }
}

function isValidSpiritTarget(entity: Entity): boolean {
  if (!isEntityAlive(entity)) return false;
  if (entity instanceof Player || entity.typeId === "minecraft:player") return false;
  if (
    entity.typeId.startsWith("elden:spirit_") ||
    entity.typeId === "elden:torrent" ||
    entity.typeId.startsWith("elden:npc_") ||
    entity.typeId === "elden:lost_runes"
  ) {
    return false;
  }
  return (
    ELDEN_MOBS[entity.typeId] !== undefined ||
    VANILLA_RUNE_TABLE[entity.typeId] !== undefined ||
    EXTRA_HOSTILE_VANILLA.has(entity.typeId)
  );
}

function collectActiveSpirits(owner: Player): Entity[] {
  const result: Entity[] = [];
  const seenIds = new Set<string>();

  const trackedIds = activeSpiritsByOwner.get(owner.id) ?? [];
  for (const id of trackedIds) {
    try {
      const ent = world.getEntity(id);
      if (ent && isEntityAlive(ent) && !seenIds.has(ent.id)) {
        seenIds.add(ent.id);
        result.push(ent);
      }
    } catch {
      // 無視
    }
  }

  // スクリプト再読込などでメモリから失われた近傍霊体も再認識
  try {
    const nearby = owner.dimension.getEntities({
      location: owner.location,
      maxDistance: 36,
    });
    for (const ent of nearby) {
      if (!isEntityAlive(ent) || !ent.typeId.startsWith("elden:spirit_")) continue;
      if (seenIds.has(ent.id)) continue;
      if (ent.getDynamicProperty(KEY_SPIRIT_OWNER) === owner.id) {
        seenIds.add(ent.id);
        result.push(ent);
      }
    }
  } catch {
    // 無視
  }

  if (result.length > 0) {
    activeSpiritsByOwner.set(
      owner.id,
      result.map((e) => e.id)
    );
  } else {
    activeSpiritsByOwner.delete(owner.id);
  }

  return result;
}

function findSafeSpawnLocation(dimension: Dimension, base: Vector3, angle: number, radius: number): Vector3 {
  const tx = base.x + Math.cos(angle) * radius;
  const tz = base.z + Math.sin(angle) * radius;
  const bx = Math.floor(tx);
  const bz = Math.floor(tz);
  const baseY = Math.floor(base.y);

  for (let dy = 2; dy >= -2; dy--) {
    try {
      const feet = dimension.getBlock({ x: bx, y: baseY + dy, z: bz });
      const head = dimension.getBlock({ x: bx, y: baseY + dy + 1, z: bz });
      if (feet && head && (feet.isAir || feet.isLiquid) && (head.isAir || head.isLiquid)) {
        return { x: tx, y: baseY + dy, z: tz };
      }
    } catch {
      break;
    }
  }
  return { x: base.x, y: base.y + 0.1, z: base.z };
}

function applySpiritLevelBuffs(spirit: Entity, def: SpiritAshDefinition, spiritLv: number): void {
  const shortTitle = def.nameJa.replace("の遺灰", "");
  spirit.nameTag = spiritLv > 0 ? `§b${shortTitle} +${spiritLv}` : `§b${shortTitle}`;
  spirit.setDynamicProperty(KEY_SPIRIT_LEVEL, spiritLv);

  if (spiritLv <= 0) return;

  try {
    // レベルに応じて最大HP上昇＆回復・攻撃/耐性強化
    spirit.addEffect("health_boost", 20 * 60 * 30, {
      amplifier: Math.min(10, spiritLv * 2 - 1),
      showParticles: false,
    });
    spirit.addEffect("resistance", 20 * 60 * 30, {
      amplifier: spiritLv >= 4 ? 1 : 0,
      showParticles: false,
    });
    spirit.addEffect("strength", 20 * 60 * 30, {
      amplifier: spiritLv >= 3 ? 1 : 0,
      showParticles: false,
    });
    const hp = spirit.getComponent("minecraft:health");
    if (hp) {
      hp.setCurrentValue(hp.effectiveMax);
    }
  } catch {
    // 無視
  }
}

function spawnParticleLine(
  dimension: Dimension,
  particleId: string,
  from: Vector3,
  to: Vector3,
  stepMeters: number
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.1) return;

  const steps = Math.max(1, Math.min(14, Math.floor(dist / stepMeters)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    safeParticle(dimension, particleId, {
      x: from.x + dx * t,
      y: from.y + dy * t,
      z: from.z + dz * t,
    });
  }
}

export function handleSpiritBellUse(player: Player): void {
  if (!player || !player.isValid) return;

  const existingSpirits = collectActiveSpirits(player);
  const selectedId = (
    SPIRIT_ASHES[getSelectedSpirit(player) as SpiritAshId] ? getSelectedSpirit(player) : "wolves"
  ) as SpiritAshId;
  const def = SPIRIT_ASHES[selectedId];

  // すでに召喚中なら帰還させる
  if (existingSpirits.length > 0) {
    for (const spirit of existingSpirits) {
      try {
        safeParticle(spirit.dimension, "elden:spirit_summon", {
          x: spirit.location.x,
          y: spirit.location.y + 0.8,
          z: spirit.location.z,
        });
        spiritAttackCooldown.delete(spirit.id);
        spiritRangedCooldown.delete(spirit.id);
        spirit.remove();
      } catch {
        // 無視
      }
    }
    activeSpiritsByOwner.delete(player.id);
    safeSound(player.dimension, "mob.phantom.flap", player.location, 0.85, 0.8);
    player.sendMessage("§b[遺灰] §r§7召喚していた霊体を還した。");
    return;
  }

  const spiritLv = getSpiritLevel(player);
  const spawnedIds: string[] = [];

  for (let i = 0; i < def.spawnCount; i++) {
    const angle = (Math.PI * 2 * i) / Math.max(1, def.spawnCount) + 0.5;
    const spawnLoc = findSafeSpawnLocation(player.dimension, player.location, angle, 2.0);
    try {
      const spirit = player.dimension.spawnEntity(def.entityId, spawnLoc);
      spirit.setDynamicProperty(KEY_SPIRIT_OWNER, player.id);
      spirit.setDynamicProperty(KEY_SPIRIT_ID, def.id);
      applySpiritLevelBuffs(spirit, def, spiritLv);
      safeParticle(player.dimension, "elden:spirit_summon", {
        x: spawnLoc.x,
        y: spawnLoc.y + 0.9,
        z: spawnLoc.z,
      });
      spawnedIds.push(spirit.id);
    } catch {
      // 無視
    }
  }

  if (spawnedIds.length === 0) {
    player.sendMessage("§c霊体の召喚に失敗しました。");
    return;
  }

  activeSpiritsByOwner.set(player.id, spawnedIds);
  safeParticle(player.dimension, "elden:spirit_summon", {
    x: player.location.x,
    y: player.location.y + 0.9,
    z: player.location.z,
  });
  safeSound(player.dimension, "mob.evocation_illager.cast_spell", player.location, 1.0, 0.9);
  safeSound(player.dimension, "random.orb", player.location, 0.75, 0.7);

  player.sendMessage(
    `§b§l[霊体召喚] §r§e${def.nameJa}${spiritLv > 0 ? ` (+${spiritLv})` : ""} §7を呼び出した！`
  );
}

export function handleSpiritAshItemUse(
  player: Player,
  itemStack: ItemStack,
  spiritId: string
): void {
  if (!player || !player.isValid) return;
  const def = SPIRIT_ASHES[spiritId as SpiritAshId];
  if (!def) return;

  const ownedBefore = getOwnedSpirits(player);
  const isNew = !ownedBefore.includes(def.id);
  if (isNew) {
    addOwnedSpirit(player, def.id);
    consumeOneMatchedItem(player, itemStack);
  }
  setSelectedSpirit(player, def.id);

  try {
    safeParticle(player.dimension, "elden:spirit_summon", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound(isNew ? "random.levelup" : "random.orb", { pitch: 1.25, volume: 0.9 });
  } catch {
    // 無視
  }

  if (isNew) {
    player.sendMessage(
      `§b§l[遺灰登録] §r§e「${def.nameJa}」§7を習得し、召喚対象に選択した！`
    );
  } else {
    player.sendMessage(
      `§b[遺灰切替] §r§e「${def.nameJa}」§7を召喚対象に選択した（既所持のため消費なし）。`
    );
  }
}

export function tickSpirits(): void {
  const now = system.currentTick;
  const players = world.getAllPlayers();
  const playerMap = new Map<string, Player>(players.map((p) => [p.id, p]));

  for (const [ownerId, spiritIds] of activeSpiritsByOwner.entries()) {
    const owner = playerMap.get(ownerId);
    if (!owner || !owner.isValid) {
      for (const sid of spiritIds) {
        try {
          world.getEntity(sid)?.remove();
        } catch {
          // 無視
        }
        spiritAttackCooldown.delete(sid);
        spiritRangedCooldown.delete(sid);
      }
      activeSpiritsByOwner.delete(ownerId);
      continue;
    }

    const aliveIds: string[] = [];
    let nearbyHostiles: Entity[] | null = null;

    for (let i = 0; i < spiritIds.length; i++) {
      const sid = spiritIds[i];
      let spirit: Entity | undefined;
      try {
        spirit = world.getEntity(sid);
      } catch {
        continue;
      }
      if (!spirit || !isEntityAlive(spirit)) {
        spiritAttackCooldown.delete(sid);
        spiritRangedCooldown.delete(sid);
        continue;
      }

      aliveIds.push(sid);

      // 所有者から 32m 以上離れた場合・別ディメンション時はテレポート追従
      const distToOwner =
        spirit.dimension.id === owner.dimension.id
          ? Math.hypot(
              spirit.location.x - owner.location.x,
              spirit.location.y - owner.location.y,
              spirit.location.z - owner.location.z
            )
          : Infinity;

      if (distToOwner > 32) {
        const tpLoc = findSafeSpawnLocation(
          owner.dimension,
          owner.location,
          (Math.PI * 2 * i) / Math.max(1, spiritIds.length),
          2.0
        );
        try {
          spirit.teleport(tpLoc, { dimension: owner.dimension });
          safeParticle(owner.dimension, "elden:spirit_summon", {
            x: tpLoc.x,
            y: tpLoc.y + 0.9,
            z: tpLoc.z,
          });
        } catch {
          // 無視
        }
        continue;
      }

      // 所有者周辺 18m 以内の敵を補助攻撃
      if (nearbyHostiles === null) {
        try {
          nearbyHostiles = owner.dimension
            .getEntities({ location: owner.location, maxDistance: 18 })
            .filter((e) => isValidSpiritTarget(e));
        } catch {
          nearbyHostiles = [];
        }
      }
      if (nearbyHostiles.length === 0) continue;

      let closestTarget: Entity | null = null;
      let bestDist = Infinity;
      for (const enemy of nearbyHostiles) {
        if (!isEntityAlive(enemy)) continue;
        const d = Math.hypot(
          enemy.location.x - spirit.location.x,
          enemy.location.y - spirit.location.y,
          enemy.location.z - spirit.location.z
        );
        if (d < bestDist) {
          bestDist = d;
          closestTarget = enemy;
        }
      }
      if (!closestTarget) continue;

      const spiritIdProp = String(spirit.getDynamicProperty(KEY_SPIRIT_ID) ?? "wolves") as SpiritAshId;
      const def = SPIRIT_ASHES[spiritIdProp] ?? SPIRIT_ASHES.wolves;
      const spiritLv = Number(spirit.getDynamicProperty(KEY_SPIRIT_LEVEL) ?? 0);
      const baseDmg = def.baseDamage * (1 + Math.max(0, spiritLv) * 0.18);

      // ティシー固有：中距離から赤黒斬撃波を放つ
      if (def.id === "tiche" && bestDist <= 13 && now >= (spiritRangedCooldown.get(sid) ?? 0)) {
        spiritRangedCooldown.set(sid, now + 50); // 2.5秒ごと
        const from = {
          x: spirit.location.x,
          y: spirit.location.y + 1.1,
          z: spirit.location.z,
        };
        const to = {
          x: closestTarget.location.x,
          y: closestTarget.location.y + 1.0,
          z: closestTarget.location.z,
        };
        spawnParticleLine(spirit.dimension, "elden:slash_arc_destined", from, to, 1.4);
        safeParticle(spirit.dimension, "elden:destined_death", to);
        safeSound(spirit.dimension, "mob.wither.shoot", from, 1.35, 0.7);

        try {
          const waveDmg = Math.max(
            4,
            Math.round(baseDmg * 1.15 * getDamageTakenMultiplier(closestTarget))
          );
          closestTarget.applyDamage(waveDmg, {
            cause: EntityDamageCause.magic,
            damagingEntity: owner,
          });
          applyStatusBuildup(closestTarget, "bleed", 18, owner);
          applyPoiseDamage(closestTarget, 12, owner);
        } catch {
          // 無視
        }
        continue;
      }

      // 近接攻撃（3.2m以内）または跳びかかり追撃
      if (bestDist <= 3.2 && now >= (spiritAttackCooldown.get(sid) ?? 0)) {
        spiritAttackCooldown.set(sid, now + (def.id === "mimic" ? 24 : 20));
        try {
          const hitDmg = Math.max(2, Math.round(baseDmg * getDamageTakenMultiplier(closestTarget)));
          closestTarget.applyDamage(hitDmg, {
            cause: EntityDamageCause.entityAttack,
            damagingEntity: owner,
          });
          const poiseAmt = def.id === "mimic" ? 16 : def.id === "tiche" ? 12 : 8;
          applyPoiseDamage(closestTarget, poiseAmt, owner);
          safeParticle(
            spirit.dimension,
            def.id === "mimic" ? "elden:slash_arc_gold" : "elden:slash_arc_cyan",
            {
              x: closestTarget.location.x,
              y: closestTarget.location.y + 1.0,
              z: closestTarget.location.z,
            }
          );
        } catch {
          // 無視
        }
      } else if (bestDist > 3.2 && bestDist <= 14) {
        // 敵方向への補助ステップ
        try {
          const dx = closestTarget.location.x - spirit.location.x;
          const dz = closestTarget.location.z - spirit.location.z;
          const len = Math.hypot(dx, dz) || 1;
          const dashForce = def.id === "wolves" ? 0.55 : 0.42;
          spirit.applyKnockback({ x: (dx / len) * dashForce, z: (dz / len) * dashForce }, 0.08);
        } catch {
          // 無視
        }
      }
    }

    if (aliveIds.length > 0) {
      activeSpiritsByOwner.set(ownerId, aliveIds);
    } else {
      activeSpiritsByOwner.delete(ownerId);
    }
  }
}
