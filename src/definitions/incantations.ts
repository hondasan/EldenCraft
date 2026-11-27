export type IncantationId =
  | "lightning_spear"
  | "blessing_of_erdtree"
  | "black_flame"
  | "rot_breath"
  | "ancient_dragons_lightning"
  | "frenzied_burst"
  | "discus_of_light"
  | "burn_o_flame";

export interface IncantationDefinition {
  id: IncantationId;
  nameJa: string;
  nameEn: string;
  cooldownSec: number;
  basePower: number;
  unlockedByDefault: boolean;
  scrollItemId?: string;
  scrollShortId?: string;
  descriptionJa: string;
}

export interface IncantationScrollDefinition {
  itemId: string;
  shortId: string;
  incantationId: IncantationId;
  nameJa: string;
  nameEn: string;
}

export const INCANTATIONS: Record<IncantationId, IncantationDefinition> = {
  lightning_spear: {
    id: "lightning_spear",
    nameJa: "雷の槍",
    nameEn: "Lightning Spear",
    cooldownSec: 2.2,
    basePower: 16,
    unlockedByDefault: true,
    descriptionJa: "黄金の雷槍を高速投擲する基本祈祷。",
  },
  blessing_of_erdtree: {
    id: "blessing_of_erdtree",
    nameJa: "黄金樹の恵み",
    nameEn: "Blessing of the Erdtree",
    cooldownSec: 12.0,
    basePower: 14,
    unlockedByDefault: true,
    descriptionJa: "自身と周囲の味方全員のHPを大きく回復し、継続再生を付与する。",
  },
  black_flame: {
    id: "black_flame",
    nameJa: "黒炎",
    nameEn: "Black Flame",
    cooldownSec: 3.0,
    basePower: 18,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_black_flame",
    scrollShortId: "scroll_black_flame",
    descriptionJa: "白黒の黒炎弾を放ち、命中対象に割合スリップダメージを与える。",
  },
  rot_breath: {
    id: "rot_breath",
    nameJa: "腐敗ブレス",
    nameEn: "Rotten Breath",
    cooldownSec: 5.5,
    basePower: 15,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_rot_breath",
    scrollShortId: "scroll_rot_breath",
    descriptionJa: "前方扇状に朱い腐敗のブレスを噴射し、強力な腐敗を蓄積する。",
  },
  ancient_dragons_lightning: {
    id: "ancient_dragons_lightning",
    nameJa: "古竜の雷撃",
    nameEn: "Ancient Dragons' Lightning Strike",
    cooldownSec: 7.5,
    basePower: 26,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_dragon_lightning",
    scrollShortId: "scroll_dragon_lightning",
    descriptionJa: "周囲の複数地点へ赤い古竜の落雷を連続召喚する。",
  },
  frenzied_burst: {
    id: "frenzied_burst",
    nameJa: "空裂狂火",
    nameEn: "Frenzied Burst",
    cooldownSec: 4.5,
    basePower: 24,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_frenzied_burst",
    scrollShortId: "scroll_frenzied_burst",
    descriptionJa: "目から超高弾速の狂い火レーザーを放ち、遠距離の敵を貫通狙撃する。",
  },
  discus_of_light: {
    id: "discus_of_light",
    nameJa: "光輪",
    nameEn: "Discus of Light",
    cooldownSec: 2.0,
    basePower: 13,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_discus_of_light",
    scrollShortId: "scroll_discus_of_light",
    descriptionJa: "黄金の光輪を前方へ放ち、折り返して戻ってくる往復ブーメラン祈祷。",
  },
  burn_o_flame: {
    id: "burn_o_flame",
    nameJa: "火よ、焼き尽くせ！",
    nameEn: "Burn, O Flame!",
    cooldownSec: 8.0,
    basePower: 28,
    unlockedByDefault: false,
    scrollItemId: "elden:scroll_burn_o_flame",
    scrollShortId: "scroll_burn_o_flame",
    descriptionJa: "自身の周囲の地面から巨大な火柱を連続噴出させる広範囲祈祷。",
  },
};

export const INCANTATION_LIST: IncantationDefinition[] = Object.values(INCANTATIONS);

export const INCANTATION_SCROLLS: IncantationScrollDefinition[] = INCANTATION_LIST
  .filter((inc) => !inc.unlockedByDefault && inc.scrollItemId && inc.scrollShortId)
  .map((inc) => ({
    itemId: inc.scrollItemId as string,
    shortId: inc.scrollShortId as string,
    incantationId: inc.id,
    nameJa: `祈祷書『${inc.nameJa}』`,
    nameEn: `Prayerbook: ${inc.nameEn}`,
  }));
