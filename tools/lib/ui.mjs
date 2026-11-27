import { Canvas, hexToRgba, mixColor } from "./png.mjs";

const C = hexToRgba;

// 6x9 セリフ風ビットマップフォント（ELDEN CRAFT 用）
const FONT_6X9 = {
  E: [
    "######",
    "##....",
    "##....",
    "#####.",
    "##....",
    "##....",
    "##....",
    "##....",
    "######",
  ],
  L: [
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "######",
  ],
  D: [
    "####..",
    "##.##.",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##.##.",
    "####..",
  ],
  N: [
    "##..##",
    "###.##",
    "######",
    "######",
    "##.###",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
  ],
  C: [
    ".####.",
    "##..##",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##..##",
    ".####.",
  ],
  R: [
    "#####.",
    "##..##",
    "##..##",
    "##..##",
    "#####.",
    "##.##.",
    "##..##",
    "##..##",
    "##..##",
  ],
  A: [
    "..##..",
    ".####.",
    "##..##",
    "##..##",
    "######",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
  ],
  F: [
    "######",
    "##....",
    "##....",
    "#####.",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
  ],
  T: [
    "######",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
  ],
  " ": [
    "......",
    "......",
    "......",
    "......",
    "......",
    "......",
    "......",
    "......",
    "......",
  ],
};

// ==========================================
// 1. ロード画面ロゴ PNG (512x128 透過PNG)
// ==========================================
export function generateUiTextures() {
  const cv = new Canvas(512, 128);

  // 背景に淡いゴールデンオーラ（透過ベース）
  cv.drawGlow(256, 64, 58, [255, 200, 70, 85]);
  cv.drawGlow(140, 64, 42, [210, 155, 45, 45]);
  cv.drawGlow(372, 64, 42, [210, 155, 45, 45]);

  // 背面中央の交差大ルーン紋章（黄金の環）
  const ringDark = [145, 98, 22, 160];
  const ringGold = [245, 204, 84, 195];
  cv.drawCircleRing(256, 56, 32, 4, ringDark);
  cv.drawCircleRing(256, 56, 32, 2, ringGold);
  cv.drawCircleRing(236, 76, 25, 3, ringDark);
  cv.drawCircleRing(236, 76, 25, 1.8, ringGold);
  cv.drawCircleRing(276, 76, 25, 3, ringDark);
  cv.drawCircleRing(276, 76, 25, 1.8, ringGold);
  cv.drawLine(256, 12, 256, 116, [255, 240, 165, 210], 2);

  // 左右装飾ライン＆小ルーン星
  cv.drawLine(24, 64, 68, 64, C("#e8ba48"), 2);
  cv.drawLine(444, 64, 488, 64, C("#e8ba48"), 2);
  cv.drawCircleRing(36, 64, 10, 1.8, C("#ffd86b"));
  cv.drawCircleRing(476, 64, 10, 1.8, C("#ffd86b"));

  // ピクセルタイポグラフィ「ELDEN CRAFT」
  const title = "ELDEN CRAFT";
  const scale = 5;
  const charW = 6 * scale; // 30
  const gap = 6;
  const totalW = title.length * charW + (title.length - 1) * gap; // 11*30 + 10*6 = 390
  const startX = Math.floor((512 - totalW) / 2);
  const startY = 38;

  const goldTop = C("#fff7bf");
  const goldMid = C("#f3c752");
  const goldBot = C("#b87c19");
  const outline = [22, 15, 8, 225];

  // まず 2px オフセットの暗い影/縁取り
  for (let idx = 0; idx < title.length; idx++) {
    const ch = title[idx];
    const rows = FONT_6X9[ch];
    if (!rows) continue;
    const ox = startX + idx * (charW + gap);
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        if (rows[r][c] !== "#") continue;
        cv.fillRect(ox + c * scale + 2, startY + r * scale + 2, scale + 1, scale + 1, outline);
      }
    }
  }

  // 次に黄金縦グラデーション文字本体
  for (let idx = 0; idx < title.length; idx++) {
    const ch = title[idx];
    const rows = FONT_6X9[ch];
    if (!rows) continue;
    const ox = startX + idx * (charW + gap);
    for (let r = 0; r < rows.length; r++) {
      const t = r / (rows.length - 1);
      const col =
        t < 0.5 ? mixColor(goldTop, goldMid, t * 2) : mixColor(goldMid, goldBot, (t - 0.5) * 2);
      for (let c = 0; c < rows[r].length; c++) {
        if (rows[r][c] !== "#") continue;
        cv.fillRect(ox + c * scale, startY + r * scale, scale, scale, col);
      }
    }
  }

  // 下部ゴールドアンダーライン
  cv.drawLine(startX - 10, startY + 9 * scale + 10, startX + totalW + 10, startY + 9 * scale + 10, C("#e5b544"), 2);

  return {
    "eldencraft_logo.png": cv.toPngBuffer(),
  };
}

// ==========================================
// 2. ロード画面 JSON UI & 日本語Tips 12種
// ==========================================
export function buildUiJsonFiles() {
  const uiTexture = {
    texture_data: {
      eldencraft_logo: {
        textures: "textures/ui/eldencraft_logo",
      },
    },
  };

  const uiDefs = {
    ui_defs: ["ui/progress_screen.json"],
  };

  const progressScreen = {
    namespace: "progress",
    eldencraft_logo_control: {
      type: "image",
      texture: "textures/ui/eldencraft_logo",
      size: [260, 65],
      anchor_from: "top_middle",
      anchor_to: "top_middle",
      offset: [0, 12],
      layer: 100,
      keep_ratio: true,
    },
    world_loading_progress_screen: {
      modifications: [
        {
          array_name: "controls",
          operation: "insert_front",
          value: {
            "eldencraft_logo@progress.eldencraft_logo_control": {},
          },
        },
      ],
    },
    modal_progress_screen: {
      modifications: [
        {
          array_name: "controls",
          operation: "insert_front",
          value: {
            "eldencraft_logo@progress.eldencraft_logo_control": {},
          },
        },
      ],
    },
  };

  const loadingMessages = {
    loading_messages: [
      "祝福に触れることで、リスポーン地点と聖杯瓶の補充、レベルアップを行える。",
      "スニーク＋ジャンプで無敵時間を伴う回避（ローリング）が発動する。ボスの連撃を見極めよ。",
      "「祝福の導き」を使えば、未踏のボス遺跡や小遺跡へ黄金の光条が導いてくれる。",
      "死すれば所持ルーンはすべてその場に落ちる。再び拾い戻す前に倒れれば、ルーンは失われる。",
      "「名刀月隠」「屍山血河」などの戦技は武器使用で発動。筋力・技量・知力の育成が威力を高める。",
      "出血は最大HPに対する割合ダメージを与え、凍傷は被ダメージを増加させる。",
      "「輝石の杖」や「夜と炎の剣」は、通常使用とスニーク＋使用で異なる魔術・戦技を繰り出せる。",
      "黄金律の祈願（ルーンガチャ）は祝福メニューから挑戦可能。30連以内で★5装備が必ず降臨する。",
      "同じシリーズの防具を4部位すべて揃えると、ステータス強化や常時バフのフルセット効果が発動する。",
      "「黒き剣のマリケス」が放つ運命の死の炎は最大HPを一時的に蝕む。回避で凌ぐのが定石だ。",
      "「エルデの獣」が地面に放つ黄金の輪は、タイミングよくジャンプすることで飛び越えられる。",
      "黄金の種子は小遺跡の宝箱や強敵から入手でき、祝福で聖杯瓶の使用回数を増やすことができる。",
    ],
  };

  return {
    uiTexture,
    uiDefs,
    progressScreen,
    loadingMessages,
  };
}
