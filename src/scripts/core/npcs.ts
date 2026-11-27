import { Entity, ItemStack, Player, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { INCANTATION_SCROLLS } from "../../definitions/incantations.ts";
import {
  MAX_SPIRIT_UPGRADE,
  SPIRIT_ASHES,
  SPIRIT_ASH_LIST,
  type SpiritAshId,
  getUpgradeCost,
} from "../../definitions/items.ts";
import { ELDEN_MOBS } from "../../definitions/mobs.ts";
import { BOSS_PROGRESSION_ORDER, RUIN_CONFIGS } from "../../definitions/structures.ts";
import { giveInitialItemsIfMissing } from "./flask.ts";
import {
  addOwnedSpirit,
  getDefeatedBosses,
  getNpcFlags,
  getOwnedSpirits,
  getPlayerStats,
  getSelectedSpirit,
  getSpiritLevel,
  setNpcFlag,
  setPlayerStats,
  setSelectedSpirit,
  setSpiritLevel,
} from "./storage.ts";
import { openBlacksmithMenu } from "./upgrade.ts";
import { isInsideRoundtable, returnFromRoundtable } from "../world/roundtable.ts";

const activeNpcTickByPlayer = new Map<string, number>();

interface ShopItem {
  itemId: string;
  label: string;
  price: number;
  count: number;
  description: string;
}

const TWIN_MAIDEN_CATEGORIES: Array<{ title: string; subtitle: string; items: ShopItem[] }> = [
  {
    title: "強化素材・触媒・種子",
    subtitle: "鍛石、黄金律の聖印、黄金の種子、写し身の雫など",
    items: [
      { itemId: "elden:smithing_stone", label: "鍛石 ×1", price: 500, count: 1, description: "武器・遺灰の強化素材" },
      { itemId: "elden:smithing_stone", label: "鍛石 ×5", price: 2400, count: 5, description: "お得な5個セット" },
      { itemId: "elden:golden_seed", label: "黄金の種子 ×1", price: 2000, count: 1, description: "聖杯瓶の最大回数を強化" },
      { itemId: "elden:golden_order_seal", label: "黄金律の聖印", price: 1500, count: 1, description: "祈祷の詠唱触媒" },
      { itemId: "elden:spirit_bell", label: "霊呼びの鈴", price: 1000, count: 1, description: "遺灰を召喚する鈴" },
      { itemId: "elden:ash_mimic", label: "写し身の雫の遺灰", price: 6500, count: 1, description: "極めてタフな銀雫の霊体を召喚" },
      { itemId: "elden:site_of_grace_item", label: "祝福の火種 ×1", price: 800, count: 1, description: "任意の場所に祝福を設置" },
    ],
  },
  {
    title: "祈祷書（全6種）",
    subtitle: "新たな祈祷を習得する祈祷書",
    items: [
      { itemId: INCANTATION_SCROLLS[0].itemId, label: INCANTATION_SCROLLS[0].nameJa, price: 2200, count: 1, description: "黒炎弾＋割合スリップ" },
      { itemId: INCANTATION_SCROLLS[1].itemId, label: INCANTATION_SCROLLS[1].nameJa, price: 2600, count: 1, description: "扇状朱い腐敗ブレス" },
      { itemId: INCANTATION_SCROLLS[2].itemId, label: INCANTATION_SCROLLS[2].nameJa, price: 4200, count: 1, description: "周囲に古竜の赤落雷" },
      { itemId: INCANTATION_SCROLLS[3].itemId, label: INCANTATION_SCROLLS[3].nameJa, price: 3500, count: 1, description: "超弾速貫通狂火レーザー" },
      { itemId: INCANTATION_SCROLLS[4].itemId, label: INCANTATION_SCROLLS[4].nameJa, price: 2000, count: 1, description: "往復ブーメラン光輪" },
      { itemId: INCANTATION_SCROLLS[5].itemId, label: INCANTATION_SCROLLS[5].nameJa, price: 4500, count: 1, description: "連続火柱広範囲祈祷" },
    ],
  },
  {
    title: "基本タリスマン",
    subtitle: "タリスマン袋に収めて装備可能（最大4枠）",
    items: [
      { itemId: "elden:talisman_erdtree_favor", label: "黄金樹の恩寵+2", price: 4000, count: 1, description: "VIG +6 / 回避短縮(DEX+4相当)" },
      { itemId: "elden:talisman_gold_scarab", label: "金のスカラベ", price: 3000, count: 1, description: "撃破時の獲得ルーン +30%" },
      { itemId: "elden:talisman_dagger", label: "短剣のタリスマン", price: 2500, count: 1, description: "致命の一撃ダメージ +25%" },
      { itemId: "elden:talisman_crimson_assassin", label: "緋色の凶刃", price: 2800, count: 1, description: "致命成功時に最大HP35%回復" },
      { itemId: "elden:talisman_godfrey_icon", label: "ゴッドフレイの肖像", price: 3800, count: 1, description: "魔術・祈祷・戦技威力 +22%" },
    ],
  },
];

const KALE_SHOP_ITEMS: ShopItem[] = [
  { itemId: "elden:smithing_stone", label: "鍛石 ×1", price: 500, count: 1, description: "武器・遺灰強化の基本素材" },
  { itemId: "elden:golden_rune_1", label: "黄金のルーン【1】", price: 480, count: 1, description: "使用すると400ルーン獲得（死亡時ロスト防止に）" },
  { itemId: "elden:golden_rune_5", label: "黄金のルーン【5】", price: 2000, count: 1, description: "使用すると1,800ルーン獲得" },
  { itemId: "elden:scroll_black_flame", label: "祈祷書『黒炎』", price: 2200, count: 1, description: "黒炎の祈祷を習得" },
  { itemId: "elden:scroll_discus_of_light", label: "祈祷書『光輪』", price: 2000, count: 1, description: "光輪の祈祷を習得" },
  { itemId: "minecraft:torch", label: "松明 ×16", price: 120, count: 16, description: "暗闇の探索に欠かせない明かり" },
  { itemId: "elden:site_of_grace_item", label: "祝福の火種 ×1", price: 700, count: 1, description: "どこでも祝福を設置可能" },
  { itemId: "elden:greatsword", label: "グレートソード", price: 1200, count: 1, description: "初期救済：重厚な特大剣" },
  { itemId: "elden:misericorde", label: "慈悲の短剣", price: 1000, count: 1, description: "初期救済：致命倍率1.6倍の短剣" },
  { itemId: "elden:glintstone_staff", label: "輝石の杖", price: 1200, count: 1, description: "初期救済：魔術の触媒" },
  { itemId: "elden:golden_order_seal", label: "黄金律の聖印", price: 1400, count: 1, description: "初期救済：祈祷の触媒" },
];

interface BossHintInfo {
  bossId: string;
  hintJa: string;
}

const BOSS_HINTS: BossHintInfo[] = [
  {
    bossId: "elden:tree_sentinel",
    hintJa: "出血・凍傷が通りやすい。騎馬突進を回避でやり過ごし、盾衝撃波の後に戦技を叩き込め。",
  },
  {
    bossId: "elden:margit",
    hintJa: "出血・腐敗が有効。黄金武器の振り下ろし後に隙ができるため、体勢崩しから致命の一撃を狙え。",
  },
  {
    bossId: "elden:radahn",
    hintJa: "朱い腐敗に極めて弱い（耐性120）。HP50%以下のメテオダイブ時は大きく距離を取ること。",
  },
  {
    bossId: "elden:mohg",
    hintJa: "出血耐性が極めて高い（210）。凍傷や物理・魔力戦技でHP50%の「ニーヒル」発動前に押し切れ。",
  },
  {
    bossId: "elden:godfrey",
    hintJa: "連続地割れ衝撃波は回避や遠距離祈祷で凌げ。第2形態ホーラ・ルーの連続跳躍に注意。",
  },
  {
    bossId: "elden:maliketh",
    hintJa: "体勢上限(160)が低め。素早い連撃の終わりに強戦技で体勢を崩し、運命の死のスリップに注意せよ。",
  },
  {
    bossId: "elden:placidusax",
    hintJa: "雷雲ワープ強襲と双頭レーザーを見極め、遠距離魔術・祈祷や高火力戦技で確実に削り切れ。",
  },
  {
    bossId: "elden:malenia",
    hintJa: "出血・凍傷に弱い（耐性135）が腐敗は無効級。攻撃命中時に回復するため回避と遺灰の連携が鍵。",
  },
  {
    bossId: "elden:elden_beast",
    hintJa: "全状態異常耐性が高い最終試練。黄金樹の恵みで持久力を保ち、高強化武器とタリスマンで挑め。",
  },
];

function giveItem(player: Player, itemId: string, count = 1): void {
  try {
    const stack = new ItemStack(itemId, count);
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
    // アイテム未登録時等は無視
  }
}

function countItem(player: Player, itemId: string): number {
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

function consumeItems(player: Player, itemId: string, needed: number): boolean {
  if (needed <= 0) return true;
  if (countItem(player, itemId) < needed) return false;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return false;

  let remaining = needed;
  for (let i = 0; i < inv.size && remaining > 0; i++) {
    const item = inv.getItem(i);
    if (!item || item.typeId !== itemId) continue;
    if (item.amount > remaining) {
      inv.setItem(i, new ItemStack(itemId, item.amount - remaining));
      remaining = 0;
    } else {
      remaining -= item.amount;
      inv.setItem(i, undefined);
    }
  }
  return remaining === 0;
}

function deductRunes(player: Player, price: number): boolean {
  const stats = getPlayerStats(player);
  if (stats.runes < price) return false;
  stats.runes -= price;
  setPlayerStats(player, stats);
  return true;
}

function hasDefeatedBoss(defeated: string[], bossId: string): boolean {
  const shortId = bossId.replace(/^elden:/, "");
  return defeated.includes(bossId) || defeated.includes(shortId);
}

function countDefeatedMainBosses(player: Player): number {
  const defeated = getDefeatedBosses(player);
  return BOSS_PROGRESSION_ORDER.filter((ruinKind) => {
    const bossId = RUIN_CONFIGS[ruinKind].bossId;
    return bossId ? hasDefeatedBoss(defeated, bossId) : false;
  }).length;
}

function playNpcFanfare(player: Player): void {
  try {
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 1.0,
      z: player.location.z,
    });
    player.playSound("ui.toast.challenge_complete", { pitch: 1.05, volume: 0.9 });
  } catch {
    // 無視
  }
}

// ==========================================
// 1. メリナ (elden:npc_melina)
// ==========================================
async function openMelinaForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const flags = getNpcFlags(player);
  let grantedMsg = "";

  if (!flags.melina_torrent_whistle) {
    setNpcFlag(player, "melina_torrent_whistle", true);
    giveItem(player, "elden:torrent_whistle", 1);
    playNpcFanfare(player);
    player.sendMessage("§e[メリナ] §f「霊馬の指笛」を授かった！");
    grantedMsg = "\n\n§6★ 初回贈り物：§e霊馬の指笛 §7を獲得しました！\n§7使用すると霊馬トレントを呼び出せます。";
  }

  const defeatedCount = countDefeatedMainBosses(player);
  const form = new ActionFormData()
    .title("§eメリナ (Melina)")
    .body(
      [
        "§f「ようこそ、褪せ人よ。ここは戦いの外にある聖域、円卓。」",
        "§7「あなたと契約を結び、霊馬トレントの力を託しましょう。祝福の導きに従い、狭間の大ボスに挑みなさい。」",
        `§e大ボス撃破進捗: §f${defeatedCount} / ${BOSS_PROGRESSION_ORDER.length}体${grantedMsg}`,
      ].join("\n")
    );

  const inRoundtable = isInsideRoundtable(player);
  if (inRoundtable) {
    form.button("§a元の場所へ帰還する\n§7円卓を訪れる前の地点に戻る");
  }
  form.button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (inRoundtable && res.selection === 0) {
    returnFromRoundtable(player);
  }
}

// ==========================================
// 2. 鍛冶師ヒューグ (elden:npc_hewg)
// ==========================================
async function openHewgForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const stones = countItem(player, "elden:smithing_stone");
  const stats = getPlayerStats(player);

  const form = new ActionFormData()
    .title("§6鍛冶師ヒューグ (Smithing Master Hewg)")
    .body(
      [
        "§f「……来たか、褪せ人よ。何の用だ。」",
        "§7「武器を鍛えるなら、この鎚に任せな。強化したい武器を利き手に持って話しかけるんだな。」",
        "",
        `§e所持鍛石: §f${stones}個  §7|  §e所持ルーン: §f${stats.runes.toLocaleString()}`,
      ].join("\n")
    )
    .button("§b武器を鍛える（強化メニュー）\n§7鍛石とルーンで +1〜+10 へ強化")
    .button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection !== 0) return;
  openBlacksmithMenu(player);
}

// ==========================================
// 3. 調霊師ローデリカ (elden:npc_roderika)
// ==========================================
async function openRoderikaForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const ownedIds = getOwnedSpirits(player);
  const selectedId = getSelectedSpirit(player);
  const spiritLv = getSpiritLevel(player);
  const stones = countItem(player, "elden:smithing_stone");
  const stats = getPlayerStats(player);
  const selectedDef = SPIRIT_ASHES[selectedId as SpiritAshId] ?? SPIRIT_ASH_LIST[0];

  const isMax = spiritLv >= MAX_SPIRIT_UPGRADE;
  const cost = getUpgradeCost(spiritLv);

  const form = new ActionFormData()
    .title("§b調霊師ローデリカ (Spirit Tuner Roderika)")
    .body(
      [
        "§f「あの……遺灰の調霊なら、わたしに任せてください。」",
        `§e出撃中の遺灰: §f${selectedDef.nameJa} §b(+${spiritLv})`,
        `§7霊体強化補正: HP/攻撃力 +${spiritLv * 25}%`,
        `§e所持鍛石: §f${stones}個  §7|  §e所持ルーン: §f${stats.runes.toLocaleString()}`,
      ].join("\n")
    )
    .button(
      isMax
        ? `§a遺灰は最大強化済み (+${MAX_SPIRIT_UPGRADE})`
        : `§6遺灰を調霊強化 (+${spiritLv} → +${spiritLv + 1})\n§7必要: 鍛石×${cost.stones} + ${cost.runes.toLocaleString()} ルーン`
    );

  const ownedDefs = ownedIds
    .map((id) => SPIRIT_ASHES[id as SpiritAshId])
    .filter((d): d is NonNullable<typeof d> => Boolean(d));

  for (const spirit of ownedDefs) {
    const activeTag = spirit.id === selectedId ? " §a[出撃中]" : "";
    form.button(`${spirit.nameJa}${activeTag}\n§7${spirit.descriptionJa}`);
  }
  form.button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection === ownedDefs.length + 1) return;

  if (res.selection === 0) {
    if (isMax) {
      player.sendMessage(`§e遺灰はすでに最大レベル（+${MAX_SPIRIT_UPGRADE}）です。`);
      await openRoderikaForm(player);
      return;
    }
    if (stones < cost.stones) {
      player.sendMessage(`§c鍛石が足りません！（必要: ${cost.stones}個 / 所持: ${stones}個）`);
      player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
      await openRoderikaForm(player);
      return;
    }
    if (stats.runes < cost.runes) {
      player.sendMessage(
        `§cルーンが足りません！（必要: ${cost.runes.toLocaleString()} / 所持: ${stats.runes.toLocaleString()}）`
      );
      player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
      await openRoderikaForm(player);
      return;
    }
    if (!consumeItems(player, "elden:smithing_stone", cost.stones) || !deductRunes(player, cost.runes)) {
      player.sendMessage("§c調霊の素材消費に失敗しました。");
      return;
    }
    const nextLv = spiritLv + 1;
    setSpiritLevel(player, nextLv);
    playNpcFanfare(player);
    player.sendMessage(`§b§l[調霊完了] §r§e遺灰の霊力が §b+${nextLv} §eに高まった！`);
    await openRoderikaForm(player);
    return;
  }

  const chosen = ownedDefs[res.selection - 1];
  if (chosen) {
    setSelectedSpirit(player, chosen.id);
    player.playSound("random.orb", { pitch: 1.25, volume: 0.8 });
    player.sendMessage(`§b[調霊師ローデリカ] §e出撃遺灰を「${chosen.nameJa}」に切り替えました。`);
    await openRoderikaForm(player);
  }
}

// ==========================================
// 4. 双子の老婆 (elden:npc_twin_maidens)
// ==========================================
async function openTwinMaidenCategory(player: Player, catIndex: number): Promise<void> {
  if (!player.isValid) return;
  const category = TWIN_MAIDEN_CATEGORIES[catIndex];
  if (!category) return;

  const stats = getPlayerStats(player);
  const form = new ActionFormData()
    .title(`§6双子の老婆 — ${category.title}`)
    .body(`§e所持ルーン: §f${stats.runes.toLocaleString()}\n§7購入したい品を選んでください。`);

  for (const item of category.items) {
    form.button(`${item.label} §e(${item.price.toLocaleString()} R)\n§7${item.description}`);
  }
  form.button("§7戻る");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection === category.items.length) {
    await openTwinMaidensForm(player);
    return;
  }

  const chosen = category.items[res.selection];
  if (!chosen) return;

  if (!deductRunes(player, chosen.price)) {
    player.sendMessage(
      `§cルーンが足りません！（必要: ${chosen.price.toLocaleString()} / 所持: ${getPlayerStats(player).runes.toLocaleString()}）`
    );
    player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
    await openTwinMaidenCategory(player, catIndex);
    return;
  }

  giveItem(player, chosen.itemId, chosen.count);
  player.playSound("random.orb", { pitch: 1.25, volume: 0.85 });
  player.sendMessage(`§6[双子の老婆] §e${chosen.label} §7を購入した（-${chosen.price.toLocaleString()} ルーン）。`);
  await openTwinMaidenCategory(player, catIndex);
}

async function openTwinMaidensForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);

  const form = new ActionFormData()
    .title("§6双子の老婆 (Twin Maiden Husks)")
    .body(
      [
        "§f「……さあ、捧げよ。ルーンと引き換えに品を与えよう……」",
        `§e所持ルーン: §f${stats.runes.toLocaleString()}`,
      ].join("\n")
    );

  for (const cat of TWIN_MAIDEN_CATEGORIES) {
    form.button(`§e${cat.title}\n§7${cat.subtitle}`);
  }
  form.button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection === TWIN_MAIDEN_CATEGORIES.length) return;
  await openTwinMaidenCategory(player, res.selection);
}

// ==========================================
// 5. 百智卿ギデオン (elden:npc_gideon)
// ==========================================
async function openGideonHintsForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const defeated = getDefeatedBosses(player);

  const lines: string[] = ["§e【全9大ボス 攻略推奨順＆弱点ヒント】", ""];
  BOSS_HINTS.forEach((entry, idx) => {
    const mob = ELDEN_MOBS[entry.bossId];
    const done = hasDefeatedBoss(defeated, entry.bossId);
    const badge = done ? "§a[撃破済]" : "§c[未撃破]";
    lines.push(`§6${idx + 1}. ${mob?.nameJa ?? entry.bossId} ${badge}`);
    lines.push(`§7   ${entry.hintJa}`);
  });

  const form = new ActionFormData()
    .title("§b百智卿ギデオン — ボス攻略録")
    .body(lines.join("\n"))
    .button("§7戻る");

  const res = await form.show(player);
  if (!res.canceled) {
    await openGideonForm(player);
  }
}

async function openGideonForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const flags = getNpcFlags(player);
  const defeatedCount = countDefeatedMainBosses(player);

  const newlyClaimed: string[] = [];
  if (defeatedCount >= 2 && !flags.gideon_reward_2) {
    setNpcFlag(player, "gideon_reward_2", true);
    giveItem(player, "elden:golden_rune_5", 2);
    giveItem(player, "elden:smithing_stone", 3);
    newlyClaimed.push("2体撃破報酬: 黄金のルーン【5】×2 + 鍛石×3");
  }
  if (defeatedCount >= 5 && !flags.gideon_reward_5) {
    setNpcFlag(player, "gideon_reward_5", true);
    giveItem(player, "elden:hero_rune", 2);
    giveItem(player, "elden:talisman_radagon_soreseal", 1);
    newlyClaimed.push("5体撃破報酬: 英雄のルーン×2 + ラダゴンの爛れ刻印");
  }
  if (defeatedCount >= 9 && !flags.gideon_reward_9) {
    setNpcFlag(player, "gideon_reward_9", true);
    giveItem(player, "elden:lord_rune", 2);
    giveItem(player, "elden:ash_tiche", 1);
    giveItem(player, "elden:talisman_dragoncrest", 1);
    addOwnedSpirit(player, "tiche");
    newlyClaimed.push("9体全撃破報酬: 王のルーン×2 + 黒き刃、ティシーの遺灰 + 竜印の大盾のタリスマン");
  }

  if (newlyClaimed.length > 0) {
    playNpcFanfare(player);
    for (const line of newlyClaimed) {
      player.sendMessage(`§b[百智卿ギデオン] §6${line} §eを授与された！`);
    }
  }

  const fLatest = getNpcFlags(player);
  const status2 = fLatest.gideon_reward_2 ? "§a受取済" : "§72体撃破で解放";
  const status5 = fLatest.gideon_reward_5 ? "§a受取済" : "§75体撃破で解放";
  const status9 = fLatest.gideon_reward_9 ? "§a受取済" : "§79体撃破で解放";

  const bodyLines = [
    "§f「ふむ……よく来たな、同胞よ。知恵と記録こそが王への道標だ。」",
    `§e現在のボス撃破数: §f${defeatedCount} / 9体`,
    "",
    `§7・2体達成報酬 (${status2}§7): 黄金のルーン【5】×2, 鍛石×3`,
    `§7・5体達成報酬 (${status5}§7): 英雄のルーン×2, ラダゴンの爛れ刻印`,
    `§7・9体達成報酬 (${status9}§7): 王のルーン×2, ティシーの遺灰, 竜印の大盾`,
  ];
  if (newlyClaimed.length > 0) {
    bodyLines.push("", "§6★ 今回授与された報酬:", ...newlyClaimed.map((l) => `§e  + ${l}`));
  }

  const form = new ActionFormData()
    .title("§b百智卿ギデオン (Sir Gideon Ofnir)")
    .body(bodyLines.join("\n"))
    .button("§6全9ボスの攻略順＆弱点ヒント一覧\n§7未撃破ボスの弱点を確認")
    .button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection !== 0) return;
  await openGideonHintsForm(player);
}

// ==========================================
// 6. 魔女ラニ (elden:npc_ranni)
// ==========================================
async function openRanniForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const flags = getNpcFlags(player);
  const defeated = getDefeatedBosses(player);
  const grants: string[] = [];

  if (!flags.ranni_initial_gift) {
    setNpcFlag(player, "ranni_initial_gift", true);
    giveItem(player, "elden:spirit_bell", 1);
    giveItem(player, "elden:ash_wolves", 1);
    addOwnedSpirit(player, "wolves");
    grants.push("霊呼びの鈴 + はぐれ狼の遺灰");
  }
  if (hasDefeatedBoss(defeated, "elden:maliketh") && !flags.ranni_maliketh_reward) {
    setNpcFlag(player, "ranni_maliketh_reward", true);
    giveItem(player, "elden:hero_rune", 1);
    giveItem(player, "elden:smithing_stone", 4);
    grants.push("黒き剣のマリケス撃破記念: 英雄のルーン + 鍛石×4");
  }
  if (hasDefeatedBoss(defeated, "elden:elden_beast") && !flags.ranni_elden_beast_reward) {
    setNpcFlag(player, "ranni_elden_beast_reward", true);
    giveItem(player, "elden:dark_moon_greatsword", 1);
    giveItem(player, "elden:lord_rune", 1);
    grants.push("エルデの獣撃破記念: 暗月の大剣 + 王のルーン");
  }

  if (grants.length > 0) {
    playNpcFanfare(player);
    for (const g of grants) {
      player.sendMessage(`§b[魔女ラニ] §e${g} §fを授かった！`);
    }
  }

  const body = [
    "§f「……お前か。霊馬トレントの選びし者よ。」",
    "§7「遺灰を喚ぶ鈴と、旧き主の狼たちを託そう。もし黒き剣を解き放ち、黄金律を越えたなら、再び私を訪ねるがよい。」",
  ];
  if (grants.length > 0) {
    body.push("", "§b★ 授与された品:", ...grants.map((g) => `§e  + ${g}`));
  } else {
    body.push("", "§7（マリケス・エルデの獣を撃破した後に再訪すると特別な褒美がある）");
  }

  const form = new ActionFormData()
    .title("§b魔女ラニ (Ranni the Witch)")
    .body(body.join("\n"))
    .button("§7閉じる");

  await form.show(player);
}

// ==========================================
// 7. 鉄拳アレキサンダー (elden:npc_alexander)
// ==========================================
async function openAlexanderForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const flags = getNpcFlags(player);
  const defeated = getDefeatedBosses(player);
  const grants: string[] = [];

  if (!flags.alexander_shard_gift) {
    setNpcFlag(player, "alexander_shard_gift", true);
    giveItem(player, "elden:talisman_shard_of_alexander", 1);
    grants.push("アレキサンダーの破片（戦技の攻撃力+20%）");
  }
  if (hasDefeatedBoss(defeated, "elden:radahn") && !flags.alexander_radahn_gift) {
    setNpcFlag(player, "alexander_radahn_gift", true);
    giveItem(player, "elden:golden_rune_5", 1);
    giveItem(player, "elden:smithing_stone", 2);
    grants.push("星砕きラダーン戦の戦友賞: 黄金のルーン【5】 + 鍛石×2");
  }

  if (grants.length > 0) {
    playNpcFanfare(player);
    for (const g of grants) {
      player.sendMessage(`§6[鉄拳アレキサンダー] §e${g} §fを授かった！`);
    }
  }

  const body = [
    "§f「ガハハ！見事な強者に出会えたものだ！」",
    "§7「戦士たるもの、常に己の技を磨き続けねばな。この破片を持っていけ！お前の戦技をさらに研ぎ澄ましてくれるはずだ！」",
  ];
  if (grants.length > 0) {
    body.push("", "§6★ 授与された品:", ...grants.map((g) => `§e  + ${g}`));
  }

  const form = new ActionFormData()
    .title("§6鉄拳アレキサンダー (Iron Fist Alexander)")
    .body(body.join("\n"))
    .button("§7閉じる");

  await form.show(player);
}

// ==========================================
// 8. 放浪の商人カーレ (elden:npc_kale)
// ==========================================
async function openKaleForm(player: Player): Promise<void> {
  if (!player.isValid) return;
  const stats = getPlayerStats(player);

  const form = new ActionFormData()
    .title("§e放浪の商人カーレ (Merchant Kalé)")
    .body(
      [
        "§f「おお、旅の褪せ人か。よく立ち寄ってくれたな。旅の助けになる品なら置いてあるぞ。」",
        `§e所持ルーン: §f${stats.runes.toLocaleString()}`,
      ].join("\n")
    )
    .button("§a初期装備救済（無料補充）\n§7緋雫の聖杯瓶・祝福の導きを補充");

  for (const item of KALE_SHOP_ITEMS) {
    form.button(`${item.label} §e(${item.price.toLocaleString()} R)\n§7${item.description}`);
  }
  form.button("§7閉じる");

  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  if (res.selection === KALE_SHOP_ITEMS.length + 1) return;

  if (res.selection === 0) {
    giveInitialItemsIfMissing(player, true);
    player.playSound("random.orb", { pitch: 1.1, volume: 0.8 });
    player.sendMessage("§e[商人カーレ] §a初期装備（緋雫の聖杯瓶・祝福の導き）の不足分を補充したぞ！");
    await openKaleForm(player);
    return;
  }

  const chosen = KALE_SHOP_ITEMS[res.selection - 1];
  if (!chosen) return;

  if (!deductRunes(player, chosen.price)) {
    player.sendMessage(
      `§cルーンが足りません！（必要: ${chosen.price.toLocaleString()} / 所持: ${getPlayerStats(player).runes.toLocaleString()}）`
    );
    player.playSound("random.click", { pitch: 0.6, volume: 0.8 });
    await openKaleForm(player);
    return;
  }

  giveItem(player, chosen.itemId, chosen.count);
  player.playSound("random.orb", { pitch: 1.25, volume: 0.85 });
  player.sendMessage(`§e[商人カーレ] §f${chosen.label} §7を購入した（-${chosen.price.toLocaleString()} ルーン）。`);
  await openKaleForm(player);
}

// ==========================================
// 公開インタラクトハンドラ
// ==========================================
export function handleNpcInteract(player: Player, entity: Entity): void {
  if (!player || !player.isValid || !entity || !entity.isValid) return;

  const now = system.currentTick;
  const lastTick = activeNpcTickByPlayer.get(player.id) ?? -1;
  if (now === lastTick) return;
  activeNpcTickByPlayer.set(player.id, now);

  let task: Promise<void> | undefined;
  switch (entity.typeId) {
    case "elden:npc_melina":
      task = openMelinaForm(player);
      break;
    case "elden:npc_hewg":
      task = openHewgForm(player);
      break;
    case "elden:npc_roderika":
      task = openRoderikaForm(player);
      break;
    case "elden:npc_twin_maidens":
      task = openTwinMaidensForm(player);
      break;
    case "elden:npc_gideon":
      task = openGideonForm(player);
      break;
    case "elden:npc_ranni":
      task = openRanniForm(player);
      break;
    case "elden:npc_alexander":
      task = openAlexanderForm(player);
      break;
    case "elden:npc_kale":
      task = openKaleForm(player);
      break;
  }

  if (task) {
    void task.catch(() => {
      // フォームキャンセル・閉鎖時は無視
    });
  }
}
