import { Block, ItemStack, Player, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { giveInitialItemsIfMissing, refillPlayerFlask, updateFlaskLoreOnPlayer } from "./flask.ts";
import { openGachaMenu } from "./gacha.ts";
import { applyVitalityHealthBoost, getNextLevelCost, getStatRankLabel } from "./stats.ts";
import {
  GracePoint,
  getFlaskState,
  getPlayerGraces,
  getPlayerStats,
  setFlaskState,
  setPlayerGraces,
  setPlayerStats,
} from "./storage.ts";
import { openTalismanMenu } from "./talismans.ts";
import {
  ROUNDTABLE_CENTER,
  isInsideRoundtable,
  returnFromRoundtable,
  teleportToRoundtable,
} from "../world/roundtable.ts";

const DEBUFF_EFFECT_IDS = [
  "wither",
  "poison",
  "fatal_poison",
  "weakness",
  "slowness",
  "mining_fatigue",
  "nausea",
  "blindness",
  "darkness",
  "hunger",
];

const activeFormTickByPlayer = new Map<string, number>();

function makeGraceId(block: Block): string {
  return `${block.dimension.id}:${block.location.x},${block.location.y},${block.location.z}`;
}

function clearPlayerDebuffs(player: Player): void {
  for (const effectId of DEBUFF_EFFECT_IDS) {
    try {
      player.removeEffect(effectId);
    } catch {
      // 無視
    }
  }
}

function restorePlayerHealthAndFlask(player: Player): void {
  clearPlayerDebuffs(player);
  applyVitalityHealthBoost(player);

  const hpComp = player.getComponent("minecraft:health");
  if (hpComp) {
    hpComp.setCurrentValue(hpComp.effectiveMax);
  }

  refillPlayerFlask(player);
}

function upsertGracePoint(player: Player, block: Block): { grace: GracePoint; isNew: boolean } {
  const id = makeGraceId(block);
  const graces = getPlayerGraces(player);
  const existing = graces.find((g) => g.id === id);
  if (existing) {
    return { grace: existing, isNew: false };
  }

  const created: GracePoint = {
    id,
    name: `祝福 #${graces.length + 1} (${block.location.x}, ${block.location.z})`,
    dimensionId: block.dimension.id,
    x: block.location.x,
    y: block.location.y,
    z: block.location.z,
  };
  graces.push(created);
  setPlayerGraces(player, graces);
  return { grace: created, isNew: true };
}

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

function consumeOneItem(player: Player, itemId: string): boolean {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return false;
  for (let i = 0; i < inv.size; i++) {
    const item = inv.getItem(i);
    if (!item || item.typeId !== itemId) continue;
    if (item.amount > 1) {
      const updated = new ItemStack(itemId, item.amount - 1);
      inv.setItem(i, updated);
    } else {
      inv.setItem(i, undefined);
    }
    return true;
  }
  return false;
}

async function openLevelUpForm(player: Player, currentGraceId: string): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);
  const cost = getNextLevelCost(stats.level);

  const form = new ActionFormData()
    .title("§6レベルアップ")
    .body(
      [
        `§e現在レベル: §fLv.${stats.level}`,
        `§e所持ルーン: §f${stats.runes.toLocaleString()}`,
        `§e必要ルーン: §f${cost.toLocaleString()}`,
        "",
        `§7生命力(VIG): §f${stats.vig}  §7筋力(STR): §f${stats.str}`,
        `§7技量(DEX): §f${stats.dex}  §7知力(INT): §f${stats.int}`,
      ].join("\n")
    )
    .button(`生命力 VIG (${stats.vig} → ${stats.vig + 1})\n§7${getStatRankLabel("vig")}`)
    .button(`筋力 STR (${stats.str} → ${stats.str + 1})\n§7${getStatRankLabel("str")}`)
    .button(`技量 DEX (${stats.dex} → ${stats.dex + 1})\n§7${getStatRankLabel("dex")}`)
    .button(`知力 INT (${stats.int} → ${stats.int + 1})\n§7${getStatRankLabel("int")}`)
    .button("§7戻る");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection === 4) {
    if (!res.canceled && res.selection === 4) {
      await openGraceMenu(player, currentGraceId);
    }
    return;
  }

  const statKeys: Array<"vig" | "str" | "dex" | "int"> = ["vig", "str", "dex", "int"];
  const chosenKey = statKeys[res.selection];
  if (!chosenKey) return;

  const latest = getPlayerStats(player);
  const latestCost = getNextLevelCost(latest.level);
  if (latest.runes < latestCost) {
    player.sendMessage(
      `§cルーンが足りません！（必要: ${latestCost.toLocaleString()} / 所持: ${latest.runes.toLocaleString()}）`
    );
    player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
    await openLevelUpForm(player, currentGraceId);
    return;
  }

  latest.runes -= latestCost;
  latest.level += 1;
  latest[chosenKey] += 1;
  setPlayerStats(player, latest);

  if (chosenKey === "vig") {
    applyVitalityHealthBoost(player);
    const hpComp = player.getComponent("minecraft:health");
    if (hpComp) {
      hpComp.setCurrentValue(hpComp.effectiveMax);
    }
  }

  player.playSound("random.levelup", { pitch: 1.2, volume: 0.9 });
  player.sendMessage(
    `§6§l[レベルアップ] §r§eLv.${latest.level} になった！（${chosenKey.toUpperCase()} → ${latest[chosenKey]}）`
  );
  await openLevelUpForm(player, currentGraceId);
}

async function openFastTravelForm(player: Player, currentGraceId: string): Promise<void> {
  if (!player.isValid) return;
  const graces = getPlayerGraces(player);

  if (graces.length === 0) {
    player.sendMessage("§7登録された祝福がありません。");
    return;
  }

  const form = new ActionFormData()
    .title("§6ファストトラベル")
    .body("移動先の祝福を選択してください。");

  for (const g of graces) {
    const mark = g.id === currentGraceId ? " §a[現在地]" : "";
    form.button(`${g.name}${mark}\n§7(${g.x}, ${g.y}, ${g.z})`);
  }
  form.button("§7戻る");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection === graces.length) {
    await openGraceMenu(player, currentGraceId);
    return;
  }

  const dest = graces[res.selection];
  if (!dest) return;

  try {
    const dim = world.getDimension(dest.dimensionId);
    player.teleport(
      { x: dest.x + 0.5, y: dest.y + 1, z: dest.z + 0.5 },
      { dimension: dim, checkForBlocks: false }
    );
    dim.spawnParticle("elden:grace_aura", {
      x: dest.x + 0.5,
      y: dest.y + 1.0,
      z: dest.z + 0.5,
    });
    player.playSound("mob.endermen.portal", { pitch: 1.1, volume: 0.9 });
    player.sendMessage(`§e「${dest.name}」へファストトラベルした。`);
  } catch {
    player.sendMessage("§c移動先のディメンションまたは座標へテレポートできませんでした。");
  }
}

async function upgradeFlaskFromGrace(player: Player, currentGraceId: string): Promise<void> {
  if (!player.isValid) return;
  const flask = getFlaskState(player);
  const seedCount = countItemInInventory(player, "elden:golden_seed");

  if (flask.maxCharges >= 10) {
    player.sendMessage("§e緋雫の聖杯瓶はすでに最大強化（10回）に達しています。");
    player.playSound("random.click", { pitch: 0.8, volume: 0.8 });
    await openGraceMenu(player, currentGraceId);
    return;
  }

  if (seedCount <= 0) {
    player.sendMessage("§c強化に必要な「黄金の種子」がインベントリにありません。");
    player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
    await openGraceMenu(player, currentGraceId);
    return;
  }

  if (!consumeOneItem(player, "elden:golden_seed")) {
    player.sendMessage("§c黄金の種子の消費に失敗しました。");
    return;
  }

  flask.maxCharges = Math.min(10, flask.maxCharges + 1);
  flask.charges = flask.maxCharges;
  setFlaskState(player, flask);
  updateFlaskLoreOnPlayer(player);

  player.playSound("random.levelup", { pitch: 1.35, volume: 0.9 });
  player.sendMessage(
    `§6§l[聖杯瓶強化] §r§e黄金の種子を1つ捧げ、最大回数が ${flask.maxCharges}/10 に増えた！`
  );
  await openGraceMenu(player, currentGraceId);
}

async function openRenameGraceForm(player: Player, currentGraceId: string): Promise<void> {
  if (!player.isValid) return;
  const graces = getPlayerGraces(player);
  const target = graces.find((g) => g.id === currentGraceId);
  if (!target) return;

  const modal = new ModalFormData()
    .title("§6祝福の名前変更")
    .textField("新しい祝福の名前", "名前を入力", { defaultValue: target.name });

  const res = await modal.show(player);
  if (res.canceled || !res.formValues) {
    await openGraceMenu(player, currentGraceId);
    return;
  }

  const rawName = res.formValues[0];
  const trimmed = typeof rawName === "string" ? rawName.trim() : "";
  if (trimmed.length === 0) {
    player.sendMessage("§c名前が空のため変更しませんでした。");
    await openGraceMenu(player, currentGraceId);
    return;
  }

  target.name = trimmed.slice(0, 32);
  setPlayerGraces(player, graces);
  player.playSound("random.orb", { pitch: 1.2, volume: 0.7 });
  player.sendMessage(`§e祝福の名前を「${target.name}」に変更した。`);
  await openGraceMenu(player, currentGraceId);
}

async function openGraceMenu(player: Player, currentGraceId: string): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);
  const flask = getFlaskState(player);
  const graces = getPlayerGraces(player);
  const currentGrace = graces.find((g) => g.id === currentGraceId);
  const seedCount = countItemInInventory(player, "elden:golden_seed");
  const nextCost = getNextLevelCost(stats.level);
  const insideRoundtable = isInsideRoundtable(player);

  const form = new ActionFormData()
    .title(`§6祝福 — ${currentGrace?.name ?? "狭間の祝福"}`)
    .body(
      [
        `§eLv.${stats.level} §7| §eルーン: §f${stats.runes.toLocaleString()} §7(次Lv: ${nextCost.toLocaleString()})`,
        `§c聖杯瓶: §f${flask.charges}/${flask.maxCharges} §7| §6黄金の種子: §f${seedCount}個`,
      ].join("\n")
    )
    .button(
      insideRoundtable
        ? "§a元の場所へ帰還\n§7円卓を訪れる前の場所へ戻る"
        : "§e円卓へ移動（Roundtable Hold）\n§7鍛冶師ヒューグ・ローデリカ・老婆たちの待つ聖域へ"
    )
    .button("§dタリスマン装備（最大4枠）\n§7所持タリスマンの付け替え")
    .button("§6黄金律の祈願（ルーンガチャ）\n§7ルーンを捧げて★5武器・防具を獲得")
    .button(`① レベルアップ\n§7VIG:${stats.vig} STR:${stats.str} DEX:${stats.dex} INT:${stats.int}`)
    .button(`② ファストトラベル\n§7登録済み祝福 (${graces.length}箇所)`)
    .button(
      flask.maxCharges >= 10
        ? "③ 聖杯瓶強化\n§a最大強化済み (10/10)"
        : `③ 聖杯瓶強化 (種子×1消費)\n§7現在 ${flask.maxCharges}/10 (所持種子: ${seedCount})`
    )
    .button("④ 祝福の名前変更\n§7現在の祝福名を編集")
    .button("⑤ 初期アイテム再支給\n§7聖杯瓶・祝福の導きの不足分を補充");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;

  switch (res.selection) {
    case 0:
      if (insideRoundtable) {
        returnFromRoundtable(player);
      } else {
        teleportToRoundtable(player);
      }
      break;
    case 1:
      openTalismanMenu(player);
      break;
    case 2:
      openGachaMenu(player);
      break;
    case 3:
      await openLevelUpForm(player, currentGraceId);
      break;
    case 4:
      await openFastTravelForm(player, currentGraceId);
      break;
    case 5:
      await upgradeFlaskFromGrace(player, currentGraceId);
      break;
    case 6:
      await openRenameGraceForm(player, currentGraceId);
      break;
    case 7:
      giveInitialItemsIfMissing(player, true);
      player.playSound("random.orb", { pitch: 1.1, volume: 0.8 });
      player.sendMessage("§e初期アイテム（緋雫の聖杯瓶・祝福の導き）の不足分を再支給しました。");
      await openGraceMenu(player, currentGraceId);
      break;
  }
}

export function handleGraceInteract(player: Player, block: Block): void {
  if (!player || !player.isValid) return;

  const now = system.currentTick;
  const lastTick = activeFormTickByPlayer.get(player.id) ?? -1;
  if (now === lastTick) return;
  activeFormTickByPlayer.set(player.id, now);

  // リスポーン地点登録・HP全回復・デバフ解除・聖杯瓶全補充・祝福リスト登録
  player.setSpawnPoint({
    dimension: block.dimension,
    x: block.location.x,
    y: block.location.y + 1,
    z: block.location.z,
  });

  restorePlayerHealthAndFlask(player);
  const { grace, isNew } = upsertGracePoint(player, block);

  try {
    block.dimension.spawnParticle("elden:grace_aura", {
      x: block.location.x + 0.5,
      y: block.location.y + 0.9,
      z: block.location.z + 0.5,
    });
    player.playSound("random.orb", { pitch: 1.0, volume: 0.9 });
    if (isNew) {
      player.onScreenDisplay.setTitle("§6§lLOST GRACE DISCOVERED", {
        subtitle: `§e${grace.name}`,
        fadeInDuration: 6,
        stayDuration: 36,
        fadeOutDuration: 12,
      });
    }
    player.sendMessage("§e§l祝福で休んだ §r§7— HP・聖杯瓶が回復し、リスポーン地点を更新しました。");
  } catch {
    // 無視
  }

  void openGraceMenu(player, grace.id).catch(() => {
    // フォーム表示キャンセル・閉鎖時は無視
  });
}

export function tickGraceParticles(): void {
  const players = world.getAllPlayers();
  if (players.length === 0) return;

  const spawnedKeys = new Set<string>();

  for (const player of players) {
    if (!player.isValid) continue;
    const graces = getPlayerGraces(player);
    for (const grace of graces) {
      if (grace.dimensionId !== player.dimension.id) continue;
      if (spawnedKeys.has(grace.id)) continue;

      const dist = Math.hypot(
        player.location.x - (grace.x + 0.5),
        player.location.y - grace.y,
        player.location.z - (grace.z + 0.5)
      );
      if (dist > 28) continue;

      try {
        const block = player.dimension.getBlock({ x: grace.x, y: grace.y, z: grace.z });
        if (!block || block.typeId !== "elden:site_of_grace") continue;

        spawnedKeys.add(grace.id);
        player.dimension.spawnParticle("elden:grace_aura", {
          x: grace.x + 0.5,
          y: grace.y + 0.75,
          z: grace.z + 0.5,
        });
      } catch {
        // 未ロードチャンク等は無視
      }
    }

    if (isInsideRoundtable(player)) {
      const rtKey = `minecraft:overworld:${ROUNDTABLE_CENTER.x},${ROUNDTABLE_CENTER.y + 1},${ROUNDTABLE_CENTER.z}`;
      if (!spawnedKeys.has(rtKey)) {
        try {
          const rtBlock = player.dimension.getBlock({
            x: ROUNDTABLE_CENTER.x,
            y: ROUNDTABLE_CENTER.y + 1,
            z: ROUNDTABLE_CENTER.z,
          });
          if (rtBlock && rtBlock.typeId === "elden:site_of_grace") {
            spawnedKeys.add(rtKey);
            player.dimension.spawnParticle("elden:grace_aura", {
              x: ROUNDTABLE_CENTER.x + 0.5,
              y: ROUNDTABLE_CENTER.y + 1.75,
              z: ROUNDTABLE_CENTER.z + 0.5,
            });
          }
        } catch {
          // 無視
        }
      }
    }
  }
}
