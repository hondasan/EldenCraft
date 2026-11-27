import { Canvas, hexToRgba, mixColor } from "./png.mjs";

const C = hexToRgba;

export function generatePackIcon() {
  const cv = new Canvas(128, 128);
  cv.fillGradientRect(0, 0, 128, 128, C("#090b16"), C("#1b130a"));
  cv.drawGlow(64, 64, 58, [225, 175, 55, 75]);
  cv.drawGlow(64, 64, 34, [255, 215, 95, 90]);

  const gold = C("#f3c752");
  const goldBright = C("#fff1a8");
  const goldDark = C("#9f711b");

  // エルデンリング交差大ルーン紋章
  cv.drawCircleRing(64, 52, 26, 4, goldDark);
  cv.drawCircleRing(64, 52, 26, 2.5, gold);
  cv.drawCircleRing(49, 72, 22, 4, goldDark);
  cv.drawCircleRing(49, 72, 22, 2.5, gold);
  cv.drawCircleRing(79, 72, 22, 4, goldDark);
  cv.drawCircleRing(79, 72, 22, 2.5, gold);

  // 中央縦軸＆上弧
  cv.drawLine(64, 14, 64, 114, goldBright, 3);
  cv.drawLine(36, 98, 92, 98, gold, 2);
  cv.drawLine(46, 26, 82, 26, goldBright, 2);
  cv.fillCircle(64, 64, 4, goldBright);
  cv.addNoise(777, 5);
  return cv.toPngBuffer();
}

function drawDiagonalBlade(cv, opts) {
  const {
    handleColor,
    guardColor,
    bladeMain,
    bladeEdge,
    auraColor,
    width = 2,
    curved = false,
  } = opts;

  if (auraColor) {
    for (let t = 0.25; t <= 0.95; t += 0.14) {
      const px = 4 + t * 24;
      const py = 28 - t * 24;
      cv.drawGlow(px, py, 6, auraColor);
    }
  }

  // 柄
  cv.drawLine(4, 28, 10, 22, handleColor, 2);
  // 鍔・ガード
  cv.drawLine(8, 19, 13, 24, guardColor, 2);

  // 刀身
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const bx = 11 + t * 18;
    const curveOffset = curved ? Math.sin(t * Math.PI) * 1.6 : 0;
    const by = 21 - t * 18 - curveOffset;
    cv.fillCircle(bx, by, width * 0.55, bladeMain);
    cv.setPixel(bx - 1, by - 1, bladeEdge);
  }
}

export function generateItemTextures() {
  const out = {};

  // 1. 武器アイコン (32x32)
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#1f2438"),
      guardColor: C("#d7b85e"),
      bladeMain: C("#4a79b8"),
      bladeEdge: C("#98f0ff"),
      auraColor: [75, 200, 255, 85],
      width: 2,
      curved: true,
    });
    out["moonveil.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#2c1117"),
      guardColor: C("#8e252e"),
      bladeMain: C("#991122"),
      bladeEdge: C("#ff4757"),
      auraColor: [210, 20, 40, 90],
      width: 2,
      curved: true,
    });
    // 血の滴
    cv.fillCircle(24, 12, 1.5, C("#ff2e43"));
    cv.fillCircle(17, 19, 1.2, C("#d9142b"));
    out["rivers_of_blood.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#223447"),
      guardColor: C("#8cb7d9"),
      bladeMain: C("#67c3e6"),
      bladeEdge: C("#e0fbff"),
      auraColor: [110, 230, 255, 90],
      width: 3.4,
      curved: false,
    });
    out["dark_moon_greatsword.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#2b211c"),
      guardColor: C("#c59a47"),
      bladeMain: C("#554a66"),
      bladeEdge: C("#b47aff"),
      auraColor: [165, 80, 255, 85],
      width: 4.2,
      curved: true,
    });
    // 重力紋章ハイライト
    cv.drawLine(15, 17, 25, 7, C("#d9a8ff"), 1);
    out["starscourge_greatsword.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#8d6b38"),
      guardColor: C("#f2d06b"),
      bladeMain: C("#d7ad48"),
      bladeEdge: C("#fff4b8"),
      auraColor: [245, 200, 90, 75],
      width: 2,
      curved: true,
    });
    out["hand_of_malenia.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(24, 8, 7, [45, 215, 240, 120]);
    cv.drawLine(5, 27, 21, 11, C("#5c4430"), 2);
    cv.drawLine(20, 12, 24, 8, C("#d4af50"), 2);
    cv.fillCircle(25, 7, 3.2, C("#24b8e6"));
    cv.fillCircle(24, 6, 1.8, C("#aef9ff"));
    out["glintstone_staff.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#513b2d"),
      guardColor: C("#c58a43"),
      bladeMain: C("#a44332"),
      bladeEdge: C("#ff7f59"),
      auraColor: [220, 70, 50, 75],
      width: 1.5,
      curved: false,
    });
    cv.drawCircleRing(10, 22, 2.5, 1.2, C("#d99a4e"));
    out["antspur_rapier.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    cv.drawLine(5, 27, 22, 10, C("#4b3527"), 2);
    // 重厚な大鉈刃
    for (let x = 15; x <= 28; x++) {
      for (let y = 3; y <= 15; y++) {
        if (x + y >= 22 && x + y <= 36 && x - y >= 4) {
          const edge = x + y >= 34;
          cv.setPixel(x, y, edge ? C("#dce3ec") : C("#57606b"));
        }
      }
    }
    cv.fillCircle(25, 11, 1.4, C("#a91922"));
    out["executioners_greataxe.png"] = cv.toPngBuffer();
  }

  // 2. コアアイテムアイコン
  // 緋雫の聖杯瓶
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 17, 12, [235, 65, 55, 90]);
    cv.fillRect(13, 4, 6, 4, C("#d8aa45"));
    cv.fillRect(14, 8, 4, 4, C("#e8c86a"));
    cv.fillCircle(16, 19, 8.5, C("#9c7426"));
    cv.fillCircle(16, 19, 7, C("#c7222a"));
    cv.fillCircle(15, 17, 4, C("#ff595e"));
    cv.setPixel(13, 15, C("#ffd6d6"));
    cv.setPixel(14, 14, C("#ffd6d6"));
    out["flask_crimson.png"] = cv.toPngBuffer();
  }
  // 祝福の導き
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 16, 14, [255, 215, 75, 130]);
    cv.drawCircleRing(16, 16, 10, 2, C("#d49b28"));
    cv.drawLine(16, 3, 16, 29, C("#fff4ad"), 2);
    cv.drawLine(5, 16, 27, 16, C("#ffd65c"), 2);
    cv.fillCircle(16, 16, 3.5, C("#ffffff"));
    out["grace_guidance.png"] = cv.toPngBuffer();
  }
  // 黄金の種子
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 17, 12, [255, 220, 90, 115]);
    for (let y = 6; y <= 26; y++) {
      const t = (y - 6) / 20;
      const halfW = Math.sin(t * Math.PI) * 6.5;
      for (let x = Math.round(16 - halfW); x <= Math.round(16 + halfW); x++) {
        const col = Math.abs(x - 16) < 2 ? C("#fff3a3") : C("#e8b030");
        cv.setPixel(x, y, col);
      }
    }
    out["golden_seed.png"] = cv.toPngBuffer();
  }
  // 祝福アイテム
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 13, 12, [255, 210, 65, 130]);
    cv.fillRect(9, 23, 14, 5, C("#4a4a52"));
    cv.fillRect(11, 21, 10, 3, C("#6b6b76"));
    cv.drawLine(16, 6, 16, 20, C("#fff4b0"), 3);
    cv.drawLine(12, 13, 20, 13, C("#ffd048"), 2);
    out["site_of_grace_item.png"] = cv.toPngBuffer();
  }
  // 追憶 / 黄金ルーン（ボス記念）
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 16, 13, [240, 195, 70, 110]);
    cv.drawCircleRing(16, 16, 9, 2.5, C("#f7cf60"));
    cv.drawCircleRing(16, 16, 5, 1.5, C("#fff5bd"));
    cv.drawLine(16, 5, 16, 27, C("#ffe384"), 1.5);
    out["elden_remembrance.png"] = cv.toPngBuffer();
  }

  return out;
}

export function generateWeapon3DTextures() {
  const out = {};

  const makeWeaponSheet = (base, edge, guard, handle, accent) => {
    const cv = new Canvas(64, 64);
    // 刀身領域 (0..31, 0..31)
    cv.fillGradientRect(0, 0, 32, 32, base, edge);
    cv.drawLine(0, 0, 31, 31, accent, 2);
    cv.drawLine(0, 16, 31, 16, edge, 1);
    // 鍔・装飾領域 (32..63, 0..31)
    cv.fillGradientRect(32, 0, 32, 32, guard, accent);
    cv.drawCircleRing(48, 16, 10, 2, accent);
    // 柄・グリップ領域 (0..31, 32..63)
    cv.fillGradientRect(0, 32, 32, 32, handle, guard);
    for (let y = 34; y < 62; y += 5) {
      cv.drawLine(0, y, 31, y + 2, guard, 1);
    }
    // 特殊エフェクト領域 (32..63, 32..63)
    cv.fillGradientRect(32, 32, 32, 32, edge, accent);
    cv.addNoise(42, 10);
    return cv.toPngBuffer();
  };

  out["moonveil_3d.png"] = makeWeaponSheet(
    C("#2c4a7a"), C("#8eeeff"), C("#d7b55a"), C("#1a1d2e"), C("#d8fbff")
  );
  out["rivers_of_blood_3d.png"] = makeWeaponSheet(
    C("#630c18"), C("#ff364a"), C("#8c2029"), C("#240d12"), C("#ff8a96")
  );
  out["dark_moon_greatsword_3d.png"] = makeWeaponSheet(
    C("#47a2c7"), C("#d5f9ff"), C("#7cb4d6"), C("#1b2a3b"), C("#ffffff")
  );
  out["starscourge_greatsword_3d.png"] = makeWeaponSheet(
    C("#3f354d"), C("#b67dff"), C("#c89d47"), C("#241b17"), C("#e7c7ff")
  );
  out["hand_of_malenia_3d.png"] = makeWeaponSheet(
    C("#c89e3c"), C("#fff3b0"), C("#e8c35f"), C("#75562b"), C("#ffffff")
  );
  out["glintstone_staff_3d.png"] = makeWeaponSheet(
    C("#189bc9"), C("#9ef7ff"), C("#d4af52"), C("#523b28"), C("#ffffff")
  );
  out["antspur_rapier_3d.png"] = makeWeaponSheet(
    C("#8f3224"), C("#ff7754"), C("#cfa154"), C("#452f23"), C("#ffc3a6")
  );
  out["executioners_greataxe_3d.png"] = makeWeaponSheet(
    C("#484f59"), C("#cfd8e3"), C("#7a1b22"), C("#422d20"), C("#eef4fa")
  );

  return out;
}

export function generateBlockTextures() {
  const out = {};

  // 祝福ブロックテクスチャ (32x32)
  {
    const cv = new Canvas(32, 32);
    // 下部：黒石台座、上部：黄金炎
    cv.fillGradientRect(0, 0, 32, 32, C("#ffdf6d"), C("#3d3a42"));
    cv.fillRect(0, 16, 32, 16, C("#46454f"));
    cv.drawGlow(16, 8, 12, [255, 228, 110, 220]);
    cv.fillCircle(16, 9, 5, C("#fff7bf"));
    cv.addNoise(99, 10);
    out["site_of_grace.png"] = cv.toPngBuffer();
  }

  const makeAltar = (stoneA, stoneB, runeColor, glowColor) => {
    const cv = new Canvas(32, 32);
    cv.fillGradientRect(0, 0, 32, 32, stoneA, stoneB);
    cv.drawCircleRing(16, 16, 11, 2, runeColor);
    cv.drawLine(16, 4, 16, 28, glowColor, 2);
    cv.drawLine(4, 16, 28, 16, runeColor, 1);
    cv.drawGlow(16, 16, 8, [glowColor[0], glowColor[1], glowColor[2], 140]);
    cv.addNoise(202, 12);
    return cv.toPngBuffer();
  };

  out["altar_margit.png"] = makeAltar(
    C("#3b3a44"), C("#232229"), C("#d4a43b"), C("#ffe178")
  );
  out["altar_maliketh.png"] = makeAltar(
    C("#292226"), C("#141013"), C("#b81d24"), C("#ff3b3f")
  );
  out["altar_elden_beast.png"] = makeAltar(
    C("#18213d"), C("#0c1124"), C("#f0c654"), C("#fff4b3")
  );

  return out;
}

export function generateEntityTextures() {
  const out = {};

  const makeHumanoidArmorTex = (armor, trim, cloth, eyes, blade) => {
    const cv = new Canvas(64, 64);
    cv.fillGradientRect(0, 0, 64, 32, armor, mixColor(armor, C("#101015"), 0.35));
    cv.fillGradientRect(0, 32, 64, 32, cloth, trim);
    // 装飾ライン
    for (let x = 0; x < 64; x += 8) {
      cv.drawLine(x, 0, x, 31, trim, 1);
    }
    // 目発光領域 (8..23, 8..15)
    cv.fillRect(8, 8, 16, 8, mixColor(armor, C("#050508"), 0.7));
    cv.fillRect(11, 11, 3, 2, eyes);
    cv.fillRect(18, 11, 3, 2, eyes);
    // 武器領域 (48..63, 0..31)
    cv.fillGradientRect(48, 0, 16, 32, blade, trim);
    cv.addNoise(55, 8);
    return cv.toPngBuffer();
  };

  out["banished_knight.png"] = makeHumanoidArmorTex(
    C("#707985"), C("#c8b688"), C("#6e1f26"), C("#7df5ff"), C("#cdd7e2")
  );
  out["omenkiller.png"] = makeHumanoidArmorTex(
    C("#3b2d29"), C("#8c6244"), C("#261c1a"), C("#ff7722"), C("#a4aeb8")
  );
  out["cleanrot_knight.png"] = makeHumanoidArmorTex(
    C("#c7a246"), C("#f2d57e"), C("#781a24"), C("#ff4733"), C("#e8c358")
  );

  // マルギット (128x128)
  {
    const cv = new Canvas(128, 128);
    cv.fillGradientRect(0, 0, 128, 64, C("#4c4640"), C("#292420"));
    cv.fillGradientRect(0, 64, 128, 64, C("#6b5946"), C("#3a2e25"));
    // 角＆髭ハイライト
    cv.fillRect(0, 0, 32, 32, C("#b8a88a"));
    // 顔と目
    cv.fillRect(16, 32, 32, 24, C("#5c524a"));
    cv.fillRect(22, 42, 6, 4, C("#ffbe3b"));
    cv.fillRect(36, 42, 6, 4, C("#ffbe3b"));
    // 杖 & 黄金の光武器UV (96..127)
    cv.fillGradientRect(96, 0, 32, 64, C("#6b4c30"), C("#3d2a19"));
    cv.fillGradientRect(96, 64, 32, 64, C("#ffe366"), C("#ffaa1a"));
    cv.addNoise(303, 9);
    out["margit.png"] = cv.toPngBuffer();
  }

  // マリケス (128x128)
  {
    const cv = new Canvas(128, 128);
    cv.fillGradientRect(0, 0, 128, 64, C("#18171c"), C("#0a0a0d"));
    cv.fillGradientRect(0, 64, 128, 64, C("#2a2326"), C("#120d10"));
    // 金装飾トリム
    for (let y = 0; y < 64; y += 12) {
      cv.drawLine(0, y, 95, y, C("#c99d3b"), 2);
    }
    // 紅い目
    cv.fillRect(22, 16, 6, 4, C("#ff2424"));
    cv.fillRect(38, 16, 6, 4, C("#ff2424"));
    // 黒き剣の運命の死エフェクト (96..127)
    cv.fillGradientRect(96, 0, 32, 128, C("#1c0a0d"), C("#801016"));
    cv.drawLine(112, 0, 112, 127, C("#ff3b36"), 3);
    cv.addNoise(404, 7);
    out["maliketh.png"] = cv.toPngBuffer();
  }

  // エルデの獣 (128x128: 深宇宙星雲＋黄金神経脈)
  {
    const cv = new Canvas(128, 128);
    cv.fillGradientRect(0, 0, 128, 128, C("#090f2b"), C("#19295c"));
    // 星雲の輝き
    for (let i = 0; i < 24; i++) {
      const gx = (i * 37 + 19) % 96;
      const gy = (i * 53 + 11) % 128;
      cv.drawGlow(gx, gy, 14, [80, 140, 255, 70]);
    }
    // 黄金の神経脈
    for (let y = 8; y < 120; y += 16) {
      cv.drawLine(6, y, 90, y + 6, C("#ffd966"), 1.5);
    }
    // 星屑の点
    for (let i = 0; i < 90; i++) {
      const sx = (i * 41 + 7) % 96;
      const sy = (i * 73 + 13) % 128;
      cv.setPixel(sx, sy, i % 3 === 0 ? C("#fff7b8") : C("#9be8ff"));
    }
    // 黄金の聖剣UV (96..127)
    cv.fillGradientRect(96, 0, 32, 128, C("#fff7b2"), C("#f2ae2e"));
    cv.drawGlow(112, 64, 16, [255, 240, 150, 130]);
    out["elden_beast.png"] = cv.toPngBuffer();
  }

  // ルーンの落とし物 (32x32)
  {
    const cv = new Canvas(32, 32);
    cv.fillGradientRect(0, 0, 32, 32, C("#fff5ad"), C("#d99a1e"));
    cv.drawCircleRing(16, 16, 11, 2, C("#ffffff"));
    out["lost_runes.png"] = cv.toPngBuffer();
  }

  return out;
}
