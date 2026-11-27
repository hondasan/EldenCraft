import { EntityEquippableComponent, EquipmentSlot, ItemStack, Player, system } from "@minecraft/server";
import { getFlaskState, setFlaskState } from "./storage.ts";

const flaskCooldownUntil = new Map<string, number>();

export function updateFlaskLoreOnPlayer(player: Player): void {
  const state = getFlaskState(player);
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;

  for (let i = 0; i < inv.size; i++) {
    const item = inv.getItem(i);
    if (item && item.typeId === "elden:flask_crimson") {
      item.setLore([
        `§c残回数: ${state.charges} / ${state.maxCharges}`,
        "§7使用するとHPを大きく回復する",
        "§e祝福で休むと全補充される",
      ]);
      inv.setItem(i, item);
    }
  }
}

export function refillPlayerFlask(player: Player): void {
  const state = getFlaskState(player);
  state.charges = state.maxCharges;
  setFlaskState(player, state);
  updateFlaskLoreOnPlayer(player);
}

export function handleUseFlask(player: Player): void {
  const now = system.currentTick;
  if (now < (flaskCooldownUntil.get(player.id) ?? 0)) return;

  const state = getFlaskState(player);
  if (state.charges <= 0) {
    player.sendMessage("§c緋雫の聖杯瓶が空だ！（祝福で休むと補充されます）");
    player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
    return;
  }

  const hpComp = player.getComponent("minecraft:health");
  if (!hpComp) return;

  if (hpComp.currentValue >= hpComp.effectiveMax) {
    player.sendMessage("§7HPはすでに満タンだ。");
    return;
  }

  flaskCooldownUntil.set(player.id, now + 20);
  state.charges -= 1;
  setFlaskState(player, state);

  const healAmount = Math.max(8, hpComp.effectiveMax * 0.6);
  hpComp.setCurrentValue(Math.min(hpComp.effectiveMax, hpComp.currentValue + healAmount));

  try {
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("random.drink", { pitch: 1.0, volume: 1.0 });
    player.playSound("random.orb", { pitch: 1.35, volume: 0.6 });
  } catch {
    // 無視
  }

  updateFlaskLoreOnPlayer(player);
  player.sendMessage(`§c緋雫の聖杯瓶を使用した（残り ${state.charges}/${state.maxCharges}）`);
}

export function giveInitialItemsIfMissing(player: Player, onlyMissing = false): void {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;

  let hasFlask = false;
  let hasGuidance = false;
  for (let i = 0; i < inv.size; i++) {
    const item = inv.getItem(i);
    if (!item) continue;
    if (item.typeId === "elden:flask_crimson") hasFlask = true;
    if (item.typeId === "elden:grace_guidance") hasGuidance = true;
  }

  if (!onlyMissing || !hasFlask) {
    if (!hasFlask) inv.addItem(new ItemStack("elden:flask_crimson", 1));
  }
  if (!onlyMissing || !hasGuidance) {
    if (!hasGuidance) inv.addItem(new ItemStack("elden:grace_guidance", 1));
  }
  updateFlaskLoreOnPlayer(player);

  // オフハンドではなくメインバーを汚さぬようメッセージ
  const eq = player.getComponent("minecraft:equippable") as EntityEquippableComponent | undefined;
  void eq;
  void EquipmentSlot;
}
