import { ARMOR_ITEM_LIST } from "./armors.ts";
import { WEAPON_LIST } from "./weapons.ts";

export const GACHA_SINGLE_COST = 1000;
export const GACHA_TEN_COST = 9000;
export const GACHA_PITY_LIMIT = 30;

export type GachaRarity = 3 | 4 | 5;

export interface GachaReward {
  rarity: GachaRarity;
  kind: "item" | "runes";
  itemId?: string;
  count: number;
  runesAmount?: number;
  labelJa: string;
}

const STAR5_WEAPONS = WEAPON_LIST.filter((w) => w.rarityTier === 3);
const STAR4_WEAPONS = WEAPON_LIST.filter((w) => w.rarityTier <= 2);
const STAR5_ARMORS = ARMOR_ITEM_LIST.filter((a) => a.rarity === 5);
const STAR4_ARMORS = ARMOR_ITEM_LIST.filter((a) => a.rarity === 4);

const STAR5_POOL: GachaReward[] = [
  ...STAR5_WEAPONS.map((w) => ({
    rarity: 5 as const,
    kind: "item" as const,
    itemId: w.id,
    count: 1,
    labelJa: `★5 武器: ${w.nameJa}`,
  })),
  ...STAR5_ARMORS.map((a) => ({
    rarity: 5 as const,
    kind: "item" as const,
    itemId: a.id,
    count: 1,
    labelJa: `★5 防具: ${a.nameJa}`,
  })),
];

const STAR4_POOL: GachaReward[] = [
  ...STAR4_WEAPONS.map((w) => ({
    rarity: 4 as const,
    kind: "item" as const,
    itemId: w.id,
    count: 1,
    labelJa: `★4 武器: ${w.nameJa}`,
  })),
  ...STAR4_ARMORS.map((a) => ({
    rarity: 4 as const,
    kind: "item" as const,
    itemId: a.id,
    count: 1,
    labelJa: `★4 防具: ${a.nameJa}`,
  })),
  {
    rarity: 4,
    kind: "item",
    itemId: "elden:golden_seed",
    count: 2,
    labelJa: "★4 黄金の種子 x2",
  },
  {
    rarity: 4,
    kind: "item",
    itemId: "elden:talisman_dagger",
    count: 1,
    labelJa: "★4 タリスマン: 短剣のタリスマン",
  },
  {
    rarity: 4,
    kind: "item",
    itemId: "elden:talisman_gold_scarab",
    count: 1,
    labelJa: "★4 タリスマン: 金のスカラベ",
  },
  {
    rarity: 4,
    kind: "item",
    itemId: "elden:talisman_godfrey_icon",
    count: 1,
    labelJa: "★4 タリスマン: ゴッドフレイの肖像",
  },
  {
    rarity: 4,
    kind: "item",
    itemId: "elden:hero_rune",
    count: 1,
    labelJa: "★4 英雄のルーン (+5,000ルーン)",
  },
];

const STAR3_POOL: GachaReward[] = [
  {
    rarity: 3,
    kind: "item",
    itemId: "elden:golden_seed",
    count: 1,
    labelJa: "★3 黄金の種子 x1",
  },
  {
    rarity: 3,
    kind: "item",
    itemId: "elden:smithing_stone",
    count: 3,
    labelJa: "★3 鍛石 x3",
  },
  {
    rarity: 3,
    kind: "item",
    itemId: "elden:golden_rune_5",
    count: 1,
    labelJa: "★3 黄金のルーン【5】 (+1,800ルーン)",
  },
  {
    rarity: 3,
    kind: "item",
    itemId: "elden:site_of_grace_item",
    count: 1,
    labelJa: "★3 祝福の火種 x1",
  },
  {
    rarity: 3,
    kind: "item",
    itemId: "minecraft:enchanted_golden_apple",
    count: 1,
    labelJa: "★3 エンチャント金リンゴ x1",
  },
  {
    rarity: 3,
    kind: "item",
    itemId: "minecraft:golden_apple",
    count: 3,
    labelJa: "★3 金のリンゴ x3",
  },
  {
    rarity: 3,
    kind: "runes",
    count: 1,
    runesAmount: 600,
    labelJa: "★3 ルーンの塊 (+600ルーン)",
  },
];

function pick<T>(arr: T[], rng: () => number): T {
  const idx = Math.min(arr.length - 1, Math.floor(rng() * arr.length));
  return arr[idx];
}

export function rollGachaOnce(
  pityCount: number,
  rng: () => number = Math.random,
  guaranteeAtLeast4 = false
): { reward: GachaReward; nextPity: number } {
  const isPityHit = pityCount + 1 >= GACHA_PITY_LIMIT;
  if (isPityHit) {
    return {
      reward: pick(STAR5_POOL, rng),
      nextPity: 0,
    };
  }

  const r = rng();
  if (r < 0.05) {
    return {
      reward: pick(STAR5_POOL, rng),
      nextPity: 0,
    };
  }
  if (r < 0.30 || guaranteeAtLeast4) {
    return {
      reward: pick(STAR4_POOL, rng),
      nextPity: pityCount + 1,
    };
  }
  return {
    reward: pick(STAR3_POOL, rng),
    nextPity: pityCount + 1,
  };
}

export function rollGachaTen(
  startPity: number,
  rng: () => number = Math.random
): { rewards: GachaReward[]; nextPity: number } {
  const rewards: GachaReward[] = [];
  let pity = startPity;
  let has4Plus = false;

  for (let i = 0; i < 10; i++) {
    const force4Plus = i === 9 && !has4Plus;
    const res = rollGachaOnce(pity, rng, force4Plus);
    rewards.push(res.reward);
    if (res.reward.rarity >= 4) {
      has4Plus = true;
    }
    pity = res.nextPity;
  }

  return { rewards, nextPity: pity };
}

export { STAR5_POOL, STAR4_POOL, STAR3_POOL };
