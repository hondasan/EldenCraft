import { ItemStack, Player } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import {
  MAX_WEAPON_UPGRADE,
  getUpgradeCost,
  getUpgradeDamageMultiplier,
} from "../../definitions/items.ts";
import { WEAPONS } from "../../definitions/weapons.ts";
import { getPlayerStats, setPlayerStats } from "./storage.ts";

const KEY_UPGRADE_LV = "elden:upgrade_lv";
const SMITHING_STONE_ID = "elden:smithing_stone";

function countItemInInventory(player: Player, itemId: string): number {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return 0;
  let total = 0;
  for (let i = 0; i < inv.size; i++) {
    const item = inv.getItem(i);
    if (item && item.typeId === itemId) {
      total += item.amount;
    }
  }
  return total;
}

function consumeItemsFromInventory(player: Player, itemId: string, count: number): boolean {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return false;
  if (countItemInInventory(player, itemId) < count) return false;

  let remaining = count;
  for (let i = 0; i < inv.size && remaining > 0; i++) {
    const item = inv.getItem(i);
    if (!item || item.typeId !== itemId) continue;

    if (item.amount > remaining) {
      item.amount -= remaining;
      inv.setItem(i, item);
      remaining = 0;
    } else {
      remaining -= item.amount;
      inv.setItem(i, undefined);
    }
  }
  return remaining === 0;
}

export function getWeaponUpgradeLevel(itemStack?: ItemStack): number {
  if (!itemStack) return 0;
  try {
    const raw = itemStack.getDynamicProperty(KEY_UPGRADE_LV);
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return Math.max(0, Math.min(MAX_WEAPON_UPGRADE, Math.floor(raw)));
    }
  } catch {
    // 無視
  }
  return 0;
}

export function applyWeaponUpgrade(itemStack: ItemStack, newLevel: number): ItemStack {
  const clamped = Math.max(0, Math.min(MAX_WEAPON_UPGRADE, Math.floor(newLevel)));
  const updated = itemStack.clone();
  updated.setDynamicProperty(KEY_UPGRADE_LV, clamped);

  const weaponDef = WEAPONS[updated.typeId];
  const baseName = weaponDef?.nameJa ?? updated.typeId;

  if (clamped > 0) {
    updated.nameTag = `§b${baseName} +${clamped}`;
  } else {
    updated.nameTag = undefined;
  }

  const mult = getUpgradeDamageMultiplier(clamped);
  const bonusPct = Math.round((mult - 1) * 100);
  const lore: string[] = [];

  if (clamped > 0) {
    lore.push(`§6強化段階: +${clamped} / +${MAX_WEAPON_UPGRADE}`);
    lore.push(`§e攻撃・戦技倍率: ×${mult.toFixed(2)} (+${bonusPct}%)`);
  } else {
    lore.push(`§7強化段階: 未強化 (最大 +${MAX_WEAPON_UPGRADE})`);
  }

  if (weaponDef) {
    lore.push(`§b戦技: ${weaponDef.skillNameJa}`);
    lore.push(`§7${weaponDef.loreJa}`);
  }

  updated.setLore(lore);
  return updated;
}

async function showBlacksmithMenuAsync(player: Player): Promise<void> {
  if (!player || !player.isValid) return;

  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;

  const slotIndex = player.selectedSlotIndex;
  const held = inv.getItem(slotIndex);
  const weaponDef = held ? WEAPONS[held.typeId] : undefined;

  if (!held || !weaponDef) {
    const infoForm = new ActionFormData()
      .title("§6鍛冶師ヒューグ — 武器強化")
      .body(
        [
          "§7「…武器を鍛えたいなら、メインハンドに握って見せろ。」",
          "",
          "§c現在メインハンドに強化可能なエルデン武器を持っていません。",
          "§7（全33種のエルデン武器・聖印が強化対象です）",
        ].join("\n")
      )
      .button("§7閉じる");
    await infoForm.show(player);
    return;
  }

  const currentLv = getWeaponUpgradeLevel(held);
  const stonesOwned = countItemInInventory(player, SMITHING_STONE_ID);
  const stats = getPlayerStats(player);
  const curMult = getUpgradeDamageMultiplier(currentLv);

  if (currentLv >= MAX_WEAPON_UPGRADE) {
    const maxForm = new ActionFormData()
      .title("§6鍛冶師ヒューグ — 武器強化")
      .body(
        [
          `§e対象武器: §b${weaponDef.nameJa} +${currentLv}`,
          `§a最大強化済み (+${MAX_WEAPON_UPGRADE} / 威力 ×${curMult.toFixed(2)})`,
          "",
          "§7「…見事な業物だ。これ以上俺が打つ余地はないな。」",
        ].join("\n")
      )
      .button("§7閉じる");
    await maxForm.show(player);
    return;
  }

  const nextLv = currentLv + 1;
  const cost = getUpgradeCost(currentLv);
  const nextMult = getUpgradeDamageMultiplier(nextLv);
  const hasEnoughStones = stonesOwned >= cost.stones;
  const hasEnoughRunes = stats.runes >= cost.runes;
  const canUpgrade = hasEnoughStones && hasEnoughRunes;

  const form = new ActionFormData()
    .title("§6鍛冶師ヒューグ — 武器強化")
    .body(
      [
        `§e対象武器: §b${weaponDef.nameJa} ${currentLv > 0 ? `+${currentLv}` : "(未強化)"}`,
        `§e強化後　: §b${weaponDef.nameJa} +${nextLv}`,
        `§e攻撃倍率: §f×${curMult.toFixed(2)} §7→ §a×${nextMult.toFixed(2)}`,
        "",
        `§7必要鍛石: ${hasEnoughStones ? "§a" : "§c"}${cost.stones}個 §7(所持: ${stonesOwned}個)`,
        `§7必要ルーン: ${hasEnoughRunes ? "§a" : "§c"}${cost.runes.toLocaleString()} §7(所持: ${stats.runes.toLocaleString()})`,
      ].join("\n")
    )
    .button(
      canUpgrade
        ? `§6武器を鍛える (+${currentLv} → +${nextLv})\n§7鍛石×${cost.stones}・${cost.runes.toLocaleString()}ルーン消費`
        : `§c素材・ルーン不足 (+${currentLv} → +${nextLv})\n§7鍛石×${cost.stones}・${cost.runes.toLocaleString()}ルーン必要`
    )
    .button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection !== 0) return;

  // 実行直前にインベントリ・コストを再検証
  const latestHeld = inv.getItem(slotIndex);
  if (!latestHeld || latestHeld.typeId !== held.typeId || getWeaponUpgradeLevel(latestHeld) !== currentLv) {
    player.sendMessage("§c装備が変更されたため強化を中断しました。");
    return;
  }

  const latestStats = getPlayerStats(player);
  if (countItemInInventory(player, SMITHING_STONE_ID) < cost.stones || latestStats.runes < cost.runes) {
    try {
      player.playSound("random.click", { pitch: 0.6, volume: 0.85 });
    } catch {
      // 無視
    }
    player.sendMessage("§c鍛石またはルーンが不足しています。");
    await showBlacksmithMenuAsync(player);
    return;
  }

  if (!consumeItemsFromInventory(player, SMITHING_STONE_ID, cost.stones)) {
    player.sendMessage("§c鍛石の消費に失敗しました。");
    return;
  }

  latestStats.runes -= cost.runes;
  setPlayerStats(player, latestStats);

  const upgraded = applyWeaponUpgrade(latestHeld, nextLv);
  inv.setItem(slotIndex, upgraded);

  try {
    player.dimension.spawnParticle("elden:golden_wave", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("random.anvil_use", { pitch: 1.0, volume: 0.9 });
    player.playSound("random.levelup", { pitch: 1.35, volume: 0.65 });
  } catch {
    // 無視
  }

  player.sendMessage(
    `§6§l[武器強化] §r§e「${weaponDef.nameJa}」を §b+${nextLv} §eへ強化した！（攻撃・戦技倍率 ×${nextMult.toFixed(2)}）`
  );

  await showBlacksmithMenuAsync(player);
}

export function openBlacksmithMenu(player: Player): void {
  if (!player || !player.isValid) return;
  void showBlacksmithMenuAsync(player).catch(() => {
    // フォーム閉鎖時は無視
  });
}
