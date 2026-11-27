import { ItemStack, Player, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { MAX_TALISMAN_SLOTS, TALISMANS, TalismanId } from "../../definitions/talismans.ts";
import { applyVitalityHealthBoost } from "./stats.ts";
import {
  addOwnedTalisman,
  getEquippedTalismans,
  getOwnedTalismans,
  setEquippedTalismans,
} from "./storage.ts";

export interface EquippedTalismanBonus {
  vig: number;
  str: number;
  dex: number;
  int: number;
  skillDamageMult: number;
  incantationMagicMult: number;
  bleedMult: number;
  critMult: number;
  critHealRatio: number;
  runeMult: number;
  comboBonusMult: number;
  hasDragoncrest: boolean;
  hasBloodExultation: boolean;
}

const BLOOD_EXULTATION_DURATION_TICKS = 20 * 15;
const COMBO_WINDOW_TICKS = 20 * 4;
const COMBO_STEP_BONUS = 0.06;
const MAX_COMBO_STACKS = 4; // 最大 +24% (1.24)

interface ComboState {
  stacks: number;
  untilTick: number;
}

const bloodExultationUntilMap = new Map<string, number>();
const comboStateMap = new Map<string, ComboState>();
const activeMenuTickMap = new Map<string, number>();

function createEmptyBonus(): EquippedTalismanBonus {
  return {
    vig: 0,
    str: 0,
    dex: 0,
    int: 0,
    skillDamageMult: 1.0,
    incantationMagicMult: 1.0,
    bleedMult: 1.0,
    critMult: 1.0,
    critHealRatio: 0,
    runeMult: 1.0,
    comboBonusMult: 1.0,
    hasDragoncrest: false,
    hasBloodExultation: false,
  };
}

function roundMult(val: number): number {
  return Math.round(val * 1000) / 1000;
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

export function getEquippedTalismanBonus(player: Player): EquippedTalismanBonus {
  const bonus = createEmptyBonus();
  if (!player || !player.isValid) return bonus;

  const equipped = getEquippedTalismans(player);
  const now = system.currentTick;
  let hasRottenWinged = false;

  for (const rawId of equipped) {
    switch (rawId as TalismanId) {
      case "shard_of_alexander":
        bonus.skillDamageMult *= 1.2;
        break;
      case "erdtree_favor":
        bonus.vig += 6;
        bonus.dex += 4;
        break;
      case "radagon_soreseal":
        bonus.vig += 5;
        bonus.str += 5;
        bonus.dex += 5;
        bonus.int += 5;
        break;
      case "lord_of_blood_exultation":
        bonus.bleedMult *= 1.3;
        bonus.hasBloodExultation = true;
        if ((bloodExultationUntilMap.get(player.id) ?? 0) > now) {
          bonus.skillDamageMult *= 1.2;
        }
        break;
      case "crimson_assassin_dagger":
        bonus.critHealRatio = Math.max(bonus.critHealRatio, 0.35);
        break;
      case "dagger_talisman":
        bonus.critMult *= 1.25;
        break;
      case "gold_scarab":
        bonus.runeMult *= 1.3;
        break;
      case "dragoncrest_greatshield":
        bonus.hasDragoncrest = true;
        break;
      case "rotten_winged_sword":
        hasRottenWinged = true;
        break;
      case "godfrey_icon":
        bonus.incantationMagicMult *= 1.22;
        break;
    }
  }

  if (hasRottenWinged) {
    const combo = comboStateMap.get(player.id);
    if (combo && combo.untilTick > now && combo.stacks > 0) {
      bonus.comboBonusMult = roundMult(1 + Math.min(MAX_COMBO_STACKS, combo.stacks) * COMBO_STEP_BONUS);
    }
  }

  bonus.skillDamageMult = roundMult(bonus.skillDamageMult);
  bonus.incantationMagicMult = roundMult(bonus.incantationMagicMult);
  bonus.bleedMult = roundMult(bonus.bleedMult);
  bonus.critMult = roundMult(bonus.critMult);
  bonus.runeMult = roundMult(bonus.runeMult);

  return bonus;
}

export function handleTalismanItemUse(
  player: Player,
  itemStack: ItemStack,
  talismanId: string
): void {
  if (!player || !player.isValid) return;
  const def = TALISMANS[talismanId as TalismanId];
  if (!def) return;

  const added = addOwnedTalisman(player, def.id);
  if (!added) {
    try {
      player.playSound("random.click", { pitch: 0.9, volume: 0.7 });
    } catch {
      // 無視
    }
    player.sendMessage(`§7タリスマン「${def.nameJa}」はすでに所持袋に登録済みです。`);
    return;
  }

  consumeOneMatchedItem(player, itemStack);

  const equipped = getEquippedTalismans(player);
  let autoEquipped = false;
  if (equipped.length < MAX_TALISMAN_SLOTS && !equipped.includes(def.id)) {
    setEquippedTalismans(player, [...equipped, def.id]);
    applyVitalityHealthBoost(player);
    autoEquipped = true;
  }

  try {
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("random.levelup", { pitch: 1.25, volume: 0.9 });
  } catch {
    // 無視
  }

  if (autoEquipped) {
    player.sendMessage(
      `§d§l[タリスマン登録・自動装備] §r§e「${def.nameJa}」§7をタリスマン袋へ登録し、自動装備しました！`
    );
  } else {
    player.sendMessage(
      `§d§l[タリスマン登録] §r§e「${def.nameJa}」§7をタリスマン袋へ登録しました（装備枠が満杯のため未装備）。`
    );
  }
}

async function showTalismanMenuAsync(player: Player): Promise<void> {
  if (!player || !player.isValid) return;

  const ownedIds = getOwnedTalismans(player).filter((id) => Boolean(TALISMANS[id as TalismanId]));
  const equippedIds = getEquippedTalismans(player).filter((id) => Boolean(TALISMANS[id as TalismanId]));

  const slotLines: string[] = [];
  for (let i = 0; i < MAX_TALISMAN_SLOTS; i++) {
    const id = equippedIds[i] as TalismanId | undefined;
    const label = id ? `§d${TALISMANS[id].nameJa}` : "§7(空き枠)";
    slotLines.push(`§7枠${i + 1}: ${label}`);
  }

  const form = new ActionFormData()
    .title("§dタリスマン袋 (最大4枠)")
    .body(
      [
        `§e装備中 (${equippedIds.length}/${MAX_TALISMAN_SLOTS}):`,
        ...slotLines,
        "",
        ownedIds.length > 0
          ? "§7一覧をタップすると装備 / 解除を切り替えます。"
          : "§7まだタリスマンを所持していません。探索やNPCから入手し、使用して袋へ登録してください。",
      ].join("\n")
    );

  for (const rawId of ownedIds) {
    const def = TALISMANS[rawId as TalismanId];
    const isEquipped = equippedIds.includes(def.id);
    const prefix = isEquipped ? "§a[装備中] §f" : "§7[未装備] §f";
    form.button(`${prefix}${def.nameJa}\n§7${def.descriptionJa}`);
  }
  form.button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection >= ownedIds.length) return;

  const selectedId = ownedIds[res.selection] as TalismanId;
  const def = TALISMANS[selectedId];
  if (!def) return;

  const latestEquipped = getEquippedTalismans(player);
  if (latestEquipped.includes(selectedId)) {
    const next = latestEquipped.filter((id) => id !== selectedId);
    setEquippedTalismans(player, next);
    applyVitalityHealthBoost(player);
    try {
      player.playSound("random.click", { pitch: 0.85, volume: 0.8 });
    } catch {
      // 無視
    }
    player.sendMessage(`§7タリスマン「${def.nameJa}」を外しました。`);
  } else if (latestEquipped.length >= MAX_TALISMAN_SLOTS) {
    try {
      player.playSound("random.click", { pitch: 0.55, volume: 0.85 });
    } catch {
      // 無視
    }
    player.sendMessage(
      `§c装備枠がいっぱいです（最大${MAX_TALISMAN_SLOTS}枠）。先に装備中のタリスマンを外してください。`
    );
  } else {
    setEquippedTalismans(player, [...latestEquipped, selectedId]);
    applyVitalityHealthBoost(player);
    try {
      player.playSound("random.orb", { pitch: 1.3, volume: 0.85 });
    } catch {
      // 無視
    }
    player.sendMessage(`§dタリスマン「${def.nameJa}」を装備しました！`);
  }

  await showTalismanMenuAsync(player);
}

export function openTalismanMenu(player: Player): void {
  if (!player || !player.isValid) return;
  const now = system.currentTick;
  if ((activeMenuTickMap.get(player.id) ?? -1) === now) return;
  activeMenuTickMap.set(player.id, now);

  void showTalismanMenuAsync(player).catch(() => {
    // フォーム閉鎖時は無視
  });
}

export function notifyTalismanBleedProc(player: Player): void {
  if (!player || !player.isValid) return;
  const equipped = getEquippedTalismans(player);
  if (!equipped.includes("lord_of_blood_exultation")) return;

  const now = system.currentTick;
  bloodExultationUntilMap.set(player.id, now + BLOOD_EXULTATION_DURATION_TICKS);

  try {
    player.addEffect("strength", BLOOD_EXULTATION_DURATION_TICKS, {
      amplifier: 0,
      showParticles: false,
    });
    player.dimension.spawnParticle("elden:blood_slash", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("mob.witch.ambient", { pitch: 1.25, volume: 0.7 });
    player.onScreenDisplay.setActionBar("§c§l[血の君主の歓喜] §r§e15秒間 攻撃力上昇！");
  } catch {
    // 無視
  }
}

export function notifyTalismanHitCombo(player: Player): number {
  if (!player || !player.isValid) return 1.0;
  const equipped = getEquippedTalismans(player);
  if (!equipped.includes("rotten_winged_sword")) return 1.0;

  const now = system.currentTick;
  const prev = comboStateMap.get(player.id);
  const nextStacks =
    prev && prev.untilTick > now
      ? Math.min(MAX_COMBO_STACKS, prev.stacks + 1)
      : 1;

  comboStateMap.set(player.id, {
    stacks: nextStacks,
    untilTick: now + COMBO_WINDOW_TICKS,
  });

  return roundMult(1 + nextStacks * COMBO_STEP_BONUS);
}

export function tickTalismanEffects(): void {
  const now = system.currentTick;

  for (const [playerId, until] of bloodExultationUntilMap.entries()) {
    if (until <= now) {
      bloodExultationUntilMap.delete(playerId);
    }
  }
  for (const [playerId, combo] of comboStateMap.entries()) {
    if (combo.untilTick <= now) {
      comboStateMap.delete(playerId);
    }
  }

  for (const player of world.getAllPlayers()) {
    if (!player.isValid) continue;
    const bonus = getEquippedTalismanBonus(player);
    if (!bonus.hasDragoncrest) continue;

    try {
      const existing = player.getEffect("resistance");
      if (!existing || existing.amplifier <= 0) {
        player.addEffect("resistance", 45, {
          amplifier: 0,
          showParticles: false,
        });
      }
    } catch {
      // 無視
    }
  }
}
