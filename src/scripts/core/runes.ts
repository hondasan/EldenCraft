import { Entity, ItemStack, Player, system, Vector3, world } from "@minecraft/server";
import { ELDEN_MOBS, VANILLA_RUNE_TABLE } from "../../definitions/mobs.ts";
import { addRunes } from "./stats.ts";
import { getDroppedRunes, getPlayerStats, setDroppedRunes, setPlayerStats } from "./storage.ts";
import { getEquippedTalismanBonus } from "./talismans.ts";

const KEY_DROP_SEQ = "elden:lost_rune_seq";
const KEY_ENTITY_OWNER = "elden:owner_id";
const KEY_ENTITY_SEQ = "elden:drop_seq";

const PICKUP_RADIUS = 2.2;

function distanceBetween(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function getNextDropSeq(player: Player): number {
  const prev = player.getDynamicProperty(KEY_DROP_SEQ);
  const next = typeof prev === "number" && Number.isFinite(prev) ? prev + 1 : 1;
  player.setDynamicProperty(KEY_DROP_SEQ, next);
  return next;
}

function getCurrentDropSeq(player: Player): number {
  const cur = player.getDynamicProperty(KEY_DROP_SEQ);
  return typeof cur === "number" && Number.isFinite(cur) ? cur : 0;
}

function removeExistingLostRunesNear(playerId: string, dimensionId: string, center: Vector3, maxDistance: number): void {
  try {
    const dim = world.getDimension(dimensionId);
    const entities = dim.getEntities({
      type: "elden:lost_runes",
      location: center,
      maxDistance,
    });
    for (const ent of entities) {
      if (!ent.isValid) continue;
      if (ent.getDynamicProperty(KEY_ENTITY_OWNER) === playerId) {
        ent.remove();
      }
    }
  } catch {
    // チャンク未ロード時などは tickLostRunesPickup 側の古マーカー掃除で回収する
  }
}

export function handleEntityDeathRunes(deadEntity: Entity, killer?: Entity): void {
  if (!deadEntity) return;
  if (deadEntity.typeId === "minecraft:player" || deadEntity.typeId === "elden:lost_runes") return;

  const eldenMob = ELDEN_MOBS[deadEntity.typeId];
  // ボスのルーンは bossAI 側で参加プレイヤー全員へ配布するためスキップ
  if (eldenMob?.isBoss === true) return;

  const reward = eldenMob ? eldenMob.runeReward : (VANILLA_RUNE_TABLE[deadEntity.typeId] ?? 0);
  if (reward <= 0) return;

  if (!(killer instanceof Player) || !killer.isValid) return;

  const talisman = getEquippedTalismanBonus(killer);
  const finalReward = Math.max(1, Math.round(reward * (talisman.runeMult || 1.0)));

  addRunes(killer, finalReward);
  try {
    const scarabTag = talisman.runeMult > 1.0 ? " §6(金のスカラベ)" : "";
    killer.sendMessage(`§e+${finalReward.toLocaleString()} ルーン獲得${scarabTag}`);
    killer.playSound("random.orb", { pitch: 1.15, volume: 0.65 });
  } catch {
    // 無視
  }
}

function consumeOneMatchingItem(player: Player, typeId: string): boolean {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return false;

  const selectedSlot = player.selectedSlotIndex;
  const checkSlots: number[] = [];
  if (selectedSlot >= 0 && selectedSlot < inv.size) {
    checkSlots.push(selectedSlot);
  }
  for (let i = 0; i < inv.size; i++) {
    if (i !== selectedSlot) checkSlots.push(i);
  }

  for (const slot of checkSlots) {
    const stack = inv.getItem(slot);
    if (!stack || stack.typeId !== typeId) continue;
    if (stack.amount > 1) {
      stack.amount -= 1;
      inv.setItem(slot, stack);
    } else {
      inv.setItem(slot, undefined);
    }
    return true;
  }
  return false;
}

export function handleConsumableRuneUse(player: Player, itemStack: ItemStack, amount: number): void {
  if (!player || !player.isValid || !itemStack) return;
  const grantAmount = Math.max(0, Math.floor(amount));
  if (grantAmount <= 0) return;

  if (!consumeOneMatchingItem(player, itemStack.typeId)) return;

  addRunes(player, grantAmount);
  try {
    player.dimension.spawnParticle("elden:rune_shatter", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("random.glass", { pitch: 1.35, volume: 0.85 });
    player.playSound("random.orb", { pitch: 1.4, volume: 0.9 });
    player.sendMessage(`§e[黄金のルーン] §f+${grantAmount.toLocaleString()} ルーンを獲得！`);
  } catch {
    // 無視
  }
}

export function handlePlayerDeathRunes(player: Player): void {
  if (!player || !player.isValid) return;

  // 前回未回収の落とし物があれば消去
  const prevDropped = getDroppedRunes(player);
  if (prevDropped) {
    removeExistingLostRunesNear(
      player.id,
      prevDropped.dimensionId,
      { x: prevDropped.x, y: prevDropped.y, z: prevDropped.z },
      6
    );
  }

  const dropSeq = getNextDropSeq(player);
  const stats = getPlayerStats(player);
  const lostAmount = Math.max(0, Math.floor(stats.runes));

  if (lostAmount <= 0) {
    setDroppedRunes(player, null);
    return;
  }

  stats.runes = 0;
  setPlayerStats(player, stats);

  const loc: Vector3 = {
    x: player.location.x,
    y: player.location.y + 0.2,
    z: player.location.z,
  };

  setDroppedRunes(player, {
    amount: lostAmount,
    dimensionId: player.dimension.id,
    x: loc.x,
    y: loc.y,
    z: loc.z,
  });

  try {
    const marker = player.dimension.spawnEntity("elden:lost_runes", loc);
    marker.nameTag = `§e${player.name} のルーン (${lostAmount.toLocaleString()})`;
    marker.setDynamicProperty(KEY_ENTITY_OWNER, player.id);
    marker.setDynamicProperty(KEY_ENTITY_SEQ, dropSeq);
    player.dimension.spawnParticle("elden:grace_aura", {
      x: loc.x,
      y: loc.y + 0.6,
      z: loc.z,
    });
  } catch {
    // スポーン失敗時も座標データとして保持し、次回近づいた際に回収可能にする
  }

  try {
    player.sendMessage(`§4§lYOU DIED §r§c— ${lostAmount.toLocaleString()} ルーンを死亡地点に落とした！`);
  } catch {
    // 無視
  }
}

function grantRetrievedRunes(player: Player, amount: number): void {
  addRunes(player, amount);
  setDroppedRunes(player, null);

  try {
    player.onScreenDisplay.setTitle("§6§lRUNES RETRIEVED", {
      subtitle: `§e+${amount.toLocaleString()} ルーンを回収した`,
      fadeInDuration: 6,
      stayDuration: 40,
      fadeOutDuration: 12,
    });
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("random.levelup", { pitch: 1.25, volume: 0.9 });
    player.playSound("random.orb", { pitch: 1.4, volume: 0.7 });
    player.sendMessage(`§6§l[ルーン回収] §r§e${amount.toLocaleString()} ルーンを取り戻した！`);
  } catch {
    // 無視
  }
}

export function tickLostRunesPickup(): void {
  const now = system.currentTick;
  for (const player of world.getAllPlayers()) {
    if (!player.isValid) continue;

    const dropped = getDroppedRunes(player);
    const currentSeq = getCurrentDropSeq(player);
    let retrieved = false;

    try {
      const nearby = player.dimension.getEntities({
        type: "elden:lost_runes",
        location: player.location,
        maxDistance: 8,
      });

      for (const marker of nearby) {
        if (!marker.isValid) continue;
        const ownerId = marker.getDynamicProperty(KEY_ENTITY_OWNER);
        if (ownerId !== player.id) continue;

        const markerSeq = marker.getDynamicProperty(KEY_ENTITY_SEQ);
        if (!dropped || markerSeq !== currentSeq) {
          marker.remove();
          continue;
        }

        const dist = distanceBetween(player.location, marker.location);
        if (dist <= PICKUP_RADIUS && !retrieved) {
          retrieved = true;
          marker.remove();
          grantRetrievedRunes(player, dropped.amount);
        } else if (now % 20 === 0) {
          marker.dimension.spawnParticle("elden:grace_aura", {
            x: marker.location.x,
            y: marker.location.y + 0.7,
            z: marker.location.z,
          });
        }
      }
    } catch {
      // 無視
    }

    // マーカーエンティティが何らかの理由で消失していた場合の座標ベースフォールバック回収
    if (!retrieved && dropped && dropped.dimensionId === player.dimension.id) {
      const dist = distanceBetween(player.location, {
        x: dropped.x,
        y: dropped.y,
        z: dropped.z,
      });
      if (dist <= PICKUP_RADIUS) {
        grantRetrievedRunes(player, dropped.amount);
      }
    }
  }
}
