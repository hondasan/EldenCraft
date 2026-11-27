import { ItemStack, Player, Vector3, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import {
  GACHA_PITY_LIMIT,
  GACHA_SINGLE_COST,
  GACHA_TEN_COST,
  GachaRarity,
  GachaReward,
  STAR3_POOL,
  STAR4_POOL,
  STAR5_POOL,
  rollGachaOnce,
  rollGachaTen,
} from "../../definitions/gacha.ts";
import { addRunes } from "./stats.ts";
import { getGachaPity, getPlayerStats, setGachaPity, setPlayerStats } from "./storage.ts";

function formatRarityBadge(rarity: GachaRarity): string {
  switch (rarity) {
    case 5:
      return "§6★5";
    case 4:
      return "§d★4";
    case 3:
      return "§7★3";
  }
}

function formatRewardLine(reward: GachaReward): string {
  const badge = formatRarityBadge(reward.rarity);
  const cleanLabel = reward.labelJa.replace(/^★[345]\s*/, "");
  return `${badge} §f${cleanLabel}`;
}

function safeParticle(player: Player, particleId: string, offset: Vector3 = { x: 0, y: 1.0, z: 0 }): void {
  try {
    player.dimension.spawnParticle(particleId, {
      x: player.location.x + offset.x,
      y: player.location.y + offset.y,
      z: player.location.z + offset.z,
    });
  } catch {
    // 未ロード領域等は無視
  }
}

function grantRewardToPlayer(player: Player, reward: GachaReward): void {
  if (reward.kind === "runes") {
    const amount = reward.runesAmount ?? 0;
    if (amount > 0) {
      addRunes(player, amount);
    }
    return;
  }

  if (!reward.itemId) return;
  const count = Math.max(1, reward.count);
  try {
    const stack = new ItemStack(reward.itemId, count);
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (inv) {
      const leftover = inv.addItem(stack);
      if (leftover) {
        player.dimension.spawnItem(leftover, {
          x: player.location.x,
          y: player.location.y + 0.3,
          z: player.location.z,
        });
      }
    } else {
      player.dimension.spawnItem(stack, {
        x: player.location.x,
        y: player.location.y + 0.3,
        z: player.location.z,
      });
    }
  } catch {
    // アイテム生成失敗時は無視
  }
}

function triggerGachaEffects(player: Player, rewards: GachaReward[]): void {
  const star5Rewards = rewards.filter((r) => r.rarity === 5);
  const hasStar4 = rewards.some((r) => r.rarity === 4);

  if (star5Rewards.length > 0) {
    safeParticle(player, "elden:elden_stars", { x: 0, y: 1.2, z: 0 });
    safeParticle(player, "elden:golden_wave", { x: 0, y: 0.6, z: 0 });
    try {
      player.playSound("ui.toast.challenge_complete", { pitch: 1.0, volume: 1.0 });
    } catch {
      // 無視
    }
    const names = star5Rewards
      .map((r) => r.labelJa.replace(/^★5\s*/, ""))
      .join("、");
    world.sendMessage(
      `§6§l[黄金律の祈願] §r§e${player.name} が §6★5【${names}】§e を引き当てた！`
    );
    return;
  }

  if (hasStar4) {
    safeParticle(player, "elden:grace_aura", { x: 0, y: 1.0, z: 0 });
    try {
      player.playSound("random.levelup", { pitch: 1.25, volume: 0.9 });
    } catch {
      // 無視
    }
    return;
  }

  try {
    player.playSound("random.orb", { pitch: 1.1, volume: 0.8 });
  } catch {
    // 無視
  }
}

async function showPoolDetails(player: Player): Promise<void> {
  if (!player.isValid) return;

  const lines: string[] = [
    "§e【提供割合・天井仕様】",
    "§6★5: 5% §7（30回で★5確定天井）",
    "§d★4: 25% §7（10連時は★4以上1枠確定）",
    "§7★3: 70%",
    "",
    "§6§l▼ ★5 ラインナップ",
    ...STAR5_POOL.map((r) => `  ${formatRewardLine(r)}`),
    "",
    "§d§l▼ ★4 ラインナップ",
    ...STAR4_POOL.map((r) => `  ${formatRewardLine(r)}`),
    "",
    "§7§l▼ ★3 ラインナップ",
    ...STAR3_POOL.map((r) => `  ${formatRewardLine(r)}`),
  ];

  const form = new ActionFormData()
    .title("§6排出ラインナップ詳細")
    .body(lines.join("\n"))
    .button("§7戻る");

  const res = await form.show(player);
  if (!res.canceled) {
    await runGachaMenu(player);
  }
}

async function showResultScreen(
  player: Player,
  isTenPull: boolean,
  rewards: GachaReward[],
  nextPity: number
): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);
  const remainingPity = Math.max(0, GACHA_PITY_LIMIT - nextPity);

  const bodyLines = [
    isTenPull ? "§6§l10連祈願の結果" : "§6§l単発祈願の結果",
    "",
    ...rewards.map((r, idx) => `§8${String(idx + 1).padStart(2, "0")}. ${formatRewardLine(r)}`),
    "",
    `§e所持ルーン: §f${stats.runes.toLocaleString()}`,
    `§e天井カウント: §f${nextPity} / ${GACHA_PITY_LIMIT}（あと ${remainingPity} 回で★5確定）`,
  ];

  const form = new ActionFormData()
    .title("§6黄金律の祈願 — 結果")
    .body(bodyLines.join("\n"))
    .button("§6もう一度回す")
    .button("§7閉じる");

  const res = await form.show(player);
  if (!res.canceled && res.selection === 0) {
    await runGachaMenu(player);
  }
}

async function executePull(player: Player, isTenPull: boolean): Promise<void> {
  if (!player.isValid) return;

  const cost = isTenPull ? GACHA_TEN_COST : GACHA_SINGLE_COST;
  const stats = getPlayerStats(player);
  if (stats.runes < cost) {
    player.sendMessage(
      `§cルーンが足りません！（必要: ${cost.toLocaleString()} / 所持: ${stats.runes.toLocaleString()}）`
    );
    try {
      player.playSound("random.click", { pitch: 0.6, volume: 0.85 });
    } catch {
      // 無視
    }
    await runGachaMenu(player);
    return;
  }

  stats.runes -= cost;
  setPlayerStats(player, stats);

  const currentPity = getGachaPity(player);
  let rewards: GachaReward[];
  let nextPity: number;

  if (isTenPull) {
    const result = rollGachaTen(currentPity);
    rewards = result.rewards;
    nextPity = result.nextPity;
  } else {
    const result = rollGachaOnce(currentPity);
    rewards = [result.reward];
    nextPity = result.nextPity;
  }

  setGachaPity(player, nextPity);

  for (const reward of rewards) {
    grantRewardToPlayer(player, reward);
  }
  triggerGachaEffects(player, rewards);

  await showResultScreen(player, isTenPull, rewards, nextPity);
}

async function runGachaMenu(player: Player): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);
  const pity = getGachaPity(player);
  const remaining = Math.max(0, GACHA_PITY_LIMIT - pity);

  const form = new ActionFormData()
    .title("§6黄金律の祈願（ルーンガチャ）")
    .body(
      [
        `§e所持ルーン: §f${stats.runes.toLocaleString()}`,
        `§e天井カウント: §f${pity} / ${GACHA_PITY_LIMIT}（あと ${remaining} 回で★5確定）`,
        "",
        "§7伝説の武器・防具シリーズ・黄金の種子を引き当てよう！",
      ].join("\n")
    )
    .button(`§e単発祈願\n§7${GACHA_SINGLE_COST.toLocaleString()} ルーン`)
    .button(`§610連祈願\n§7${GACHA_TEN_COST.toLocaleString()} ルーン §d(★4以上1枠確定！)`)
    .button("§b排出ラインナップ詳細\n§7提供割合・全報酬一覧")
    .button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection === 3) return;

  switch (res.selection) {
    case 0:
      await executePull(player, false);
      break;
    case 1:
      await executePull(player, true);
      break;
    case 2:
      await showPoolDetails(player);
      break;
  }
}

export function openGachaMenu(player: Player): void {
  if (!player || !player.isValid) return;
  void runGachaMenu(player).catch(() => {
    // フォームキャンセル・閉鎖時は無視
  });
}
