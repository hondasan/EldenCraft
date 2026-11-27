export type TalismanId =
  | "shard_of_alexander"
  | "erdtree_favor"
  | "radagon_soreseal"
  | "lord_of_blood_exultation"
  | "crimson_assassin_dagger"
  | "dagger_talisman"
  | "gold_scarab"
  | "dragoncrest_greatshield"
  | "rotten_winged_sword"
  | "godfrey_icon";

export interface TalismanDefinition {
  id: TalismanId;
  itemId: string;
  shortId: string;
  nameJa: string;
  nameEn: string;
  rarity: 4 | 5;
  descriptionJa: string;
}

export const TALISMANS: Record<TalismanId, TalismanDefinition> = {
  shard_of_alexander: {
    id: "shard_of_alexander",
    itemId: "elden:talisman_shard_of_alexander",
    shortId: "talisman_shard_of_alexander",
    nameJa: "アレキサンダーの破片",
    nameEn: "Shard of Alexander",
    rarity: 5,
    descriptionJa: "戦技の攻撃力を +20% 大きく高める。",
  },
  erdtree_favor: {
    id: "erdtree_favor",
    itemId: "elden:talisman_erdtree_favor",
    shortId: "talisman_erdtree_favor",
    nameJa: "黄金樹の恩寵+2",
    nameEn: "Erdtree's Favor +2",
    rarity: 5,
    descriptionJa: "生命力(VIG) +6、回避クールダウン短縮(DEX+4相当)。",
  },
  radagon_soreseal: {
    id: "radagon_soreseal",
    itemId: "elden:talisman_radagon_soreseal",
    shortId: "talisman_radagon_soreseal",
    nameJa: "ラダゴンの爛れ刻印",
    nameEn: "Radagon's Soreseal",
    rarity: 5,
    descriptionJa: "生命力・筋力・技量・知力をすべて +5 上昇させる。",
  },
  lord_of_blood_exultation: {
    id: "lord_of_blood_exultation",
    itemId: "elden:talisman_lord_of_blood",
    shortId: "talisman_lord_of_blood",
    nameJa: "血の君主の歓喜",
    nameEn: "Lord of Blood's Exultation",
    rarity: 5,
    descriptionJa: "出血蓄積 +30% ＆ 出血発動後15秒間攻撃力 +20%。",
  },
  crimson_assassin_dagger: {
    id: "crimson_assassin_dagger",
    itemId: "elden:talisman_crimson_assassin",
    shortId: "talisman_crimson_assassin",
    nameJa: "緋色の凶刃",
    nameEn: "Assassin's Crimson Dagger",
    rarity: 4,
    descriptionJa: "致命の一撃に成功すると最大HPの 35% を回復する。",
  },
  dagger_talisman: {
    id: "dagger_talisman",
    itemId: "elden:talisman_dagger",
    shortId: "talisman_dagger",
    nameJa: "短剣のタリスマン",
    nameEn: "Dagger Talisman",
    rarity: 4,
    descriptionJa: "致命の一撃（体勢崩し・背後致命）のダメージを +25% 強化。",
  },
  gold_scarab: {
    id: "gold_scarab",
    itemId: "elden:talisman_gold_scarab",
    shortId: "talisman_gold_scarab",
    nameJa: "金のスカラベ",
    nameEn: "Gold Scarab",
    rarity: 4,
    descriptionJa: "敵撃破時の獲得ルーンが +30% 増加する。",
  },
  dragoncrest_greatshield: {
    id: "dragoncrest_greatshield",
    itemId: "elden:talisman_dragoncrest",
    shortId: "talisman_dragoncrest",
    nameJa: "竜印の大盾のタリスマン",
    nameEn: "Dragoncrest Greatshield Talisman",
    rarity: 5,
    descriptionJa: "物理カット率を大きく高める（常時耐性 I 付与）。",
  },
  rotten_winged_sword: {
    id: "rotten_winged_sword",
    itemId: "elden:talisman_rotten_winged",
    shortId: "talisman_rotten_winged",
    nameJa: "腐敗翼剣の徽章",
    nameEn: "Rotten Winged Sword Insignia",
    rarity: 5,
    descriptionJa: "連続攻撃で攻撃力が段階的に最大 +24% 上昇する。",
  },
  godfrey_icon: {
    id: "godfrey_icon",
    itemId: "elden:talisman_godfrey_icon",
    shortId: "talisman_godfrey_icon",
    nameJa: "ゴッドフレイの肖像",
    nameEn: "Godfrey Icon",
    rarity: 4,
    descriptionJa: "魔術・祈祷および溜め戦技の威力を +22% 強化する。",
  },
};

export const TALISMAN_LIST: TalismanDefinition[] = Object.values(TALISMANS);
export const MAX_TALISMAN_SLOTS = 4;
