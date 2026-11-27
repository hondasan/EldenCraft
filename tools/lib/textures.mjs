import { Canvas, hexToRgba, mixColor } from "./png.mjs";

const C = hexToRgba;

export function generatePackIcon() {
  const cv = new Canvas(128, 128);
  cv.fillGradientRect(0, 0, 128, 128, C("#090b16"), C("#1b130a"));
  cv.drawGlow(64, 64, 58, [225, 175, 55, 85]);
  cv.drawGlow(64, 64, 34, [255, 215, 95, 100]);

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

  cv.drawLine(4, 28, 10, 22, handleColor, 2);
  cv.drawLine(8, 19, 13, 24, guardColor, 2);

  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const bx = 11 + t * 18;
    const curveOffset = curved ? Math.sin(t * Math.PI) * 1.6 : 0;
    const by = 21 - t * 18 - curveOffset;
    cv.fillCircle(bx, by, width * 0.55, bladeMain);
    cv.setPixel(bx - 1, by - 1, bladeEdge);
  }
}

// 32x32 防具アイコン描画ヘルパー
function drawArmorIcon(slotKind, palette) {
  const cv = new Canvas(32, 32);
  const { main, dark, trim, accent, glow } = palette;
  if (glow) {
    cv.drawGlow(16, 16, 13, glow);
  }

  if (slotKind === "helmet") {
    if (palette.isWitchHat) {
      // つば広の雪魔女帽子
      cv.fillRect(4, 20, 24, 4, main);
      cv.drawLine(4, 23, 27, 23, dark, 1);
      cv.fillRect(10, 12, 12, 8, main);
      cv.fillRect(12, 7, 9, 6, main);
      cv.fillRect(16, 4, 7, 4, mixColor(main, accent, 0.25));
      cv.drawLine(10, 19, 21, 19, trim, 1);
      cv.setPixel(16, 15, accent);
    } else {
      // 兜本体
      cv.fillRect(8, 9, 16, 16, dark);
      cv.fillRect(9, 10, 14, 14, main);
      cv.fillRect(11, 16, 10, 3, C("#101218")); // 目スリット
      cv.drawLine(16, 9, 16, 24, trim, 1);
      if (palette.plume === "white") {
        cv.drawLine(15, 7, 25, 16, C("#eef4ff"), 3);
      } else if (palette.plume === "red") {
        cv.drawLine(15, 5, 27, 17, C("#d92626"), 3);
        cv.drawLine(6, 10, 8, 5, trim, 2);
        cv.drawLine(25, 10, 23, 5, trim, 2);
      } else if (palette.plume === "wings") {
        cv.drawLine(4, 7, 9, 14, trim, 2);
        cv.drawLine(27, 7, 22, 14, trim, 2);
      } else if (palette.plume === "beast") {
        cv.drawLine(8, 9, 6, 4, trim, 2);
        cv.drawLine(23, 9, 25, 4, trim, 2);
        cv.setPixel(13, 17, accent);
        cv.setPixel(18, 17, accent);
      } else if (palette.plume === "horns") {
        cv.drawLine(9, 9, 6, 3, trim, 2);
        cv.drawLine(22, 9, 25, 3, trim, 2);
        cv.fillRect(15, 4, 2, 6, trim);
      }
    }
  } else if (slotKind === "chestplate") {
    // 鎧・ローブ
    cv.fillRect(6, 7, 20, 19, dark);
    cv.fillRect(7, 8, 18, 17, main);
    cv.fillRect(4, 8, 5, 10, trim); // 左肩
    cv.fillRect(23, 8, 5, 10, trim); // 右肩
    cv.fillRect(13, 7, 6, 4, C("#00000000"));
    cv.drawLine(16, 11, 16, 24, trim, 2);
    cv.drawLine(8, 14, 23, 14, accent, 1);
    cv.fillCircle(16, 14, 2, accent);
  } else if (slotKind === "leggings") {
    // 足甲
    cv.fillRect(8, 6, 16, 6, trim);
    cv.fillRect(8, 12, 7, 15, main);
    cv.fillRect(17, 12, 7, 15, main);
    cv.drawLine(11, 12, 11, 26, dark, 1);
    cv.drawLine(20, 12, 20, 26, dark, 1);
    cv.fillRect(9, 17, 5, 3, accent); // 膝当て
    cv.fillRect(18, 17, 5, 3, accent);
  } else {
    // 具足・ブーツ
    cv.fillRect(6, 12, 8, 13, main);
    cv.fillRect(5, 22, 10, 4, dark);
    cv.fillRect(18, 12, 8, 13, main);
    cv.fillRect(17, 22, 10, 4, dark);
    cv.drawLine(6, 14, 13, 14, trim, 2);
    cv.drawLine(18, 14, 25, 14, trim, 2);
    cv.setPixel(10, 18, accent);
    cv.setPixel(22, 18, accent);
  }

  cv.addNoise(111, 6);
  return cv.toPngBuffer();
}

export function generateItemTextures() {
  const out = {};

  // ==========================================
  // 1. 全16武器アイコン (32x32)
  // ==========================================
  // (1) 名刀月隠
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
  // (2) 屍山血河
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
    cv.fillCircle(24, 12, 1.5, C("#ff2e43"));
    cv.fillCircle(17, 19, 1.2, C("#d9142b"));
    out["rivers_of_blood.png"] = cv.toPngBuffer();
  }
  // (3) 暗月の大剣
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
  // (4) 星砕きの大剣
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#2b211c"),
      guardColor: C("#c59a47"),
      bladeMain: C("#4a3e5e"),
      bladeEdge: C("#b47aff"),
      auraColor: [165, 80, 255, 85],
      width: 4.4,
      curved: true,
    });
    cv.drawLine(15, 17, 25, 7, C("#d9a8ff"), 1);
    out["starscourge_greatsword.png"] = cv.toPngBuffer();
  }
  // (5) マレニアの義手刀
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
  // (6) 輝石の杖
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(24, 8, 7, [45, 215, 240, 120]);
    cv.drawLine(5, 27, 21, 11, C("#5c4430"), 2);
    cv.drawLine(20, 12, 24, 8, C("#d4af50"), 2);
    cv.fillCircle(25, 7, 3.2, C("#24b8e6"));
    cv.fillCircle(24, 6, 1.8, C("#aef9ff"));
    out["glintstone_staff.png"] = cv.toPngBuffer();
  }
  // (7) 蟻棘のレイピア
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
  // (8) 断胴の大鉈
  {
    const cv = new Canvas(32, 32);
    cv.drawLine(5, 27, 22, 10, C("#4b3527"), 2);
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
  // (9) 冒涜の聖剣（黄金・赤銅刃にうねる赤い触手）
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#3b1a14"),
      guardColor: C("#d9aa43"),
      bladeMain: C("#b38436"),
      bladeEdge: C("#ffd97a"),
      auraColor: [225, 45, 25, 95],
      width: 3.4,
      curved: false,
    });
    // 赤い触手模様
    cv.drawLine(12, 18, 17, 17, C("#d91e2a"), 1.5);
    cv.drawLine(17, 17, 18, 12, C("#ff3b30"), 1.5);
    cv.drawLine(18, 12, 25, 9, C("#d91e2a"), 1.5);
    cv.setPixel(23, 6, C("#ff6644"));
    out["blasphemous_blade.png"] = cv.toPngBuffer();
  }
  // (10) 神の遺剣（黄金の二重螺旋）
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(18, 14, 12, [255, 225, 110, 110]);
    cv.drawLine(5, 27, 11, 21, C("#a67f2a"), 2);
    cv.drawLine(9, 19, 13, 23, C("#f5d76e"), 2);
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const cx = 11 + t * 17;
      const cy = 21 - t * 17;
      const w = Math.sin(t * Math.PI * 3.5) * 1.8;
      cv.setPixel(cx + w, cy + w, C("#fff7bf"));
      cv.setPixel(cx - w, cy - w, C("#eab434"));
    }
    out["sacred_relic_sword.png"] = cv.toPngBuffer();
  }
  // (11) マリケスの黒き剣（黒曜刃＋運命の死の赤線）
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#1b171c"),
      guardColor: C("#c99d3b"),
      bladeMain: C("#1a161c"),
      bladeEdge: C("#ff332b"),
      auraColor: [215, 25, 25, 95],
      width: 4.0,
      curved: false,
    });
    cv.drawLine(14, 18, 25, 7, C("#ff2b24"), 1);
    cv.setPixel(27, 5, C("#ff7755"));
    out["malikeths_black_blade.png"] = cv.toPngBuffer();
  }
  // (12) モーグウィンの聖槍（三叉聖槍）
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(24, 8, 9, [215, 20, 45, 105]);
    cv.drawLine(4, 28, 21, 11, C("#3d1c1e"), 2);
    cv.drawLine(17, 11, 21, 15, C("#d4a442"), 2);
    // 三叉
    cv.drawLine(21, 11, 29, 3, C("#d92136"), 2);
    cv.drawLine(18, 9, 25, 2, C("#ff4757"), 1.5);
    cv.drawLine(23, 14, 30, 7, C("#ff4757"), 1.5);
    out["mohgwyns_sacred_spear.png"] = cv.toPngBuffer();
  }
  // (13) グランサクスの雷（紅雷槍）
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(20, 12, 11, [255, 50, 45, 105]);
    cv.drawLine(4, 28, 17, 15, C("#9c7238"), 2);
    cv.drawLine(14, 13, 19, 18, C("#e0a94f"), 2);
    // ジグザグ紅雷穂先
    cv.drawLine(17, 15, 21, 13, C("#ff3b30"), 2);
    cv.drawLine(21, 13, 22, 9, C("#ff8a73"), 2);
    cv.drawLine(22, 9, 28, 4, C("#ff2424"), 2);
    out["bolt_of_gransax.png"] = cv.toPngBuffer();
  }
  // (14) 夜と炎の剣（青と赤の宝石装飾直剣）
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#221f2b"),
      guardColor: C("#e0b84f"),
      bladeMain: C("#8c96a6"),
      bladeEdge: C("#eef5ff"),
      auraColor: [110, 160, 255, 75],
      width: 2.3,
      curved: false,
    });
    cv.fillCircle(10, 20, 1.5, C("#24b8ff")); // 夜（青）
    cv.fillCircle(12, 22, 1.5, C("#ff4726")); // 炎（赤）
    cv.drawLine(14, 18, 22, 10, C("#33ccff"), 1);
    cv.drawLine(15, 19, 23, 11, C("#ff5522"), 1);
    out["sword_of_night_and_flame.png"] = cv.toPngBuffer();
  }
  // (15) エレオノーラの双薙刀（両端の湾曲血刃）
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 16, 12, [215, 30, 50, 85]);
    cv.drawLine(10, 22, 22, 10, C("#452b20"), 2);
    cv.fillCircle(16, 16, 2, C("#d4a848"));
    // 右上刃
    cv.drawLine(22, 10, 28, 3, C("#b51728"), 2);
    cv.setPixel(29, 3, C("#ff6677"));
    // 左下刃
    cv.drawLine(10, 22, 4, 29, C("#b51728"), 2);
    cv.setPixel(3, 29, C("#ff6677"));
    out["eleonoras_poleblade.png"] = cv.toPngBuffer();
  }
  // (16) 猟犬の長牙（大曲剣）
  {
    const cv = new Canvas(32, 32);
    drawDiagonalBlade(cv, {
      handleColor: C("#2a2320"),
      guardColor: C("#706b68"),
      bladeMain: C("#5d6570"),
      bladeEdge: C("#d7e0eb"),
      auraColor: [190, 40, 45, 60],
      width: 3.3,
      curved: true,
    });
    // 鉤状の切先
    cv.drawLine(25, 4, 29, 6, C("#dce4ee"), 2);
    cv.setPixel(23, 9, C("#b81d2a"));
    out["bloodhounds_fang.png"] = cv.toPngBuffer();
  }

  // ==========================================
  // 2. コアアイテムアイコン (32x32)
  // ==========================================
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
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 16, 14, [255, 215, 75, 130]);
    cv.drawCircleRing(16, 16, 10, 2, C("#d49b28"));
    cv.drawLine(16, 3, 16, 29, C("#fff4ad"), 2);
    cv.drawLine(5, 16, 27, 16, C("#ffd65c"), 2);
    cv.fillCircle(16, 16, 3.5, C("#ffffff"));
    out["grace_guidance.png"] = cv.toPngBuffer();
  }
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
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 13, 12, [255, 210, 65, 130]);
    cv.fillRect(9, 23, 14, 5, C("#4a4a52"));
    cv.fillRect(11, 21, 10, 3, C("#6b6b76"));
    cv.drawLine(16, 6, 16, 20, C("#fff4b0"), 3);
    cv.drawLine(12, 13, 20, 13, C("#ffd048"), 2);
    out["site_of_grace_item.png"] = cv.toPngBuffer();
  }
  {
    const cv = new Canvas(32, 32);
    cv.drawGlow(16, 16, 13, [240, 195, 70, 110]);
    cv.drawCircleRing(16, 16, 9, 2.5, C("#f7cf60"));
    cv.drawCircleRing(16, 16, 5, 1.5, C("#fff5bd"));
    cv.drawLine(16, 5, 16, 27, C("#ffe384"), 1.5);
    out["elden_remembrance.png"] = cv.toPngBuffer();
  }

  // ==========================================
  // 3. 防具 24種アイコン (32x32)
  // ==========================================
  const armorPalettes = {
    raging_wolf: {
      main: C("#747e8c"),
      dark: C("#3f4652"),
      trim: C("#c9b896"),
      accent: C("#eef3fa"),
      plume: "white",
    },
    radahn: {
      main: C("#c79b3c"),
      dark: C("#6b4a17"),
      trim: C("#f2d272"),
      accent: C("#d92626"),
      glow: [240, 180, 60, 75],
      plume: "red",
    },
    malenia: {
      main: C("#d9b44a"),
      dark: C("#7a5c1d"),
      trim: C("#fff0a8"),
      accent: C("#9e1c24"),
      glow: [255, 215, 95, 70],
      plume: "wings",
    },
    maliketh_armor: {
      main: C("#1e1b22"),
      dark: C("#0c0a0e"),
      trim: C("#c99d3b"),
      accent: C("#ff2e29"),
      glow: [210, 30, 30, 70],
      plume: "beast",
    },
    snow_witch: {
      main: C("#e6eff8"),
      dark: C("#8ba5c4"),
      trim: C("#b3d8f2"),
      accent: C("#6be0ff"),
      glow: [140, 225, 255, 75],
      isWitchHat: true,
    },
    crucible: {
      main: C("#9e4e2a"),
      dark: C("#542614"),
      trim: C("#d98b48"),
      accent: C("#ffd075"),
      plume: "horns",
    },
  };

  for (const [setId, palette] of Object.entries(armorPalettes)) {
    for (const slotKind of ["helmet", "chestplate", "leggings", "boots"]) {
      out[`${setId}_${slotKind}.png`] = drawArmorIcon(slotKind, palette);
    }
  }

  return out;
}

// ==========================================
// 4. 3D 武器テクスチャ (全16種: 128x128 独立UV)
//    Zone A [0..63, 0..63]: 刀身・メイン刃
//    Zone B [64..127, 0..63]: 鍔・ガード・装飾
//    Zone C [0..63, 64..127]: 柄・グリップ・シャフト
//    Zone D [64..127, 64..127]: 発光・ルーン・結晶・炎・触手
// ==========================================
export function generateWeapon3DTextures() {
  const out = {};

  const createSheet = (base, edge, guard, handle, accent, customFn) => {
    const cv = new Canvas(128, 128);
    // Zone A: 刀身 (0..63, 0..63)
    cv.fillGradientRect(0, 0, 64, 64, base, edge);
    cv.drawLine(0, 0, 63, 63, edge, 2);
    cv.drawLine(8, 0, 8, 63, accent, 1);
    // Zone B: 鍔・ガード (64..127, 0..63)
    cv.fillGradientRect(64, 0, 64, 64, guard, mixColor(guard, accent, 0.45));
    cv.drawCircleRing(96, 32, 18, 3, accent);
    cv.drawLine(64, 16, 127, 16, accent, 1);
    // Zone C: 柄・グリップ (0..63, 64..127)
    cv.fillGradientRect(0, 64, 64, 64, handle, mixColor(handle, guard, 0.3));
    for (let y = 66; y < 126; y += 7) {
      cv.drawLine(0, y, 63, y + 4, guard, 2);
      cv.drawLine(0, y + 4, 63, y, mixColor(handle, C("#000000"), 0.4), 1);
    }
    // Zone D: 特殊エフェクト・発光 (64..127, 64..127)
    cv.fillGradientRect(64, 64, 64, 64, edge, accent);
    cv.drawGlow(96, 96, 28, [accent[0], accent[1], accent[2], 140]);

    if (customFn) customFn(cv);
    cv.addNoise(42, 8);
    return cv.toPngBuffer();
  };

  // 1. 名刀月隠
  out["moonveil_3d.png"] = createSheet(
    C("#213863"), C("#8ceeff"), C("#d7b55a"), C("#1a1d2e"), C("#d8fbff"),
    (cv) => {
      for (let y = 4; y < 60; y += 6) {
        cv.drawLine(2, y, 24, y + 3, C("#7ee8ff"), 1);
      }
      cv.drawGlow(96, 96, 20, [110, 235, 255, 200]);
    }
  );
  // 2. 屍山血河
  out["rivers_of_blood_3d.png"] = createSheet(
    C("#4f0812"), C("#ff364a"), C("#8c2029"), C("#240d12"), C("#ff7b8a"),
    (cv) => {
      for (let y = 6; y < 58; y += 8) {
        cv.drawLine(0, y, 56, y - 4, C("#ff1f38"), 2);
      }
      cv.fillCircle(90, 90, 10, C("#ff2b3f"));
    }
  );
  // 3. 暗月の大剣
  out["dark_moon_greatsword_3d.png"] = createSheet(
    C("#3b8db5"), C("#d9fbff"), C("#8ab7d9"), C("#1b2a3b"), C("#ffffff"),
    (cv) => {
      for (let y = 8; y < 56; y += 10) {
        cv.drawLine(4, y, 22, y + 6, C("#ffffff"), 1);
        cv.drawLine(22, y + 6, 4, y + 12, C("#aef2ff"), 1);
      }
    }
  );
  // 4. 星砕きの大剣（重力紋章＆ギザ刃テクスチャ）
  out["starscourge_greatsword_3d.png"] = createSheet(
    C("#2f2938"), C("#79658c"), C("#c89d47"), C("#241b17"), C("#c57aff"),
    (cv) => {
      // 重力紋章（紫輝）
      cv.drawCircleRing(20, 28, 12, 2, C("#d99eff"));
      cv.drawLine(8, 28, 32, 28, C("#e8c2ff"), 2);
      cv.drawLine(20, 16, 20, 40, C("#e8c2ff"), 2);
      cv.drawGlow(96, 96, 24, [180, 90, 255, 190]);
    }
  );
  // 5. マレニアの義手刀
  out["hand_of_malenia_3d.png"] = createSheet(
    C("#ba8e30"), C("#fff3b0"), C("#e8c35f"), C("#6e4d23"), C("#ffffff"),
    (cv) => {
      cv.drawLine(0, 12, 60, 12, C("#fff9d6"), 2);
      cv.drawCircleRing(96, 32, 12, 2, C("#a83b28"));
    }
  );
  // 6. 輝石の杖
  out["glintstone_staff_3d.png"] = createSheet(
    C("#189bc9"), C("#9ef7ff"), C("#d4af52"), C("#4d3623"), C("#ffffff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#0f73a6"), C("#a8faff"));
      cv.drawGlow(96, 96, 22, [80, 245, 255, 220]);
    }
  );
  // 7. 蟻棘のレイピア
  out["antspur_rapier_3d.png"] = createSheet(
    C("#8f3224"), C("#ff7754"), C("#cfa154"), C("#452f23"), C("#ffc3a6"),
    (cv) => {
      for (let i = 0; i < 6; i++) {
        cv.fillCircle(12 + i * 8, 18 + (i % 2) * 14, 3, C("#ff5e3a"));
      }
    }
  );
  // 8. 断胴の大鉈
  out["executioners_greataxe_3d.png"] = createSheet(
    C("#404652"), C("#d4dde8"), C("#7a1b22"), C("#422d20"), C("#eef4fa"),
    (cv) => {
      cv.fillCircle(24, 38, 8, C("#8f141d"));
      cv.drawLine(0, 52, 63, 52, C("#f0f5fa"), 3);
    }
  );
  // 9. 冒涜の聖剣（黄金聖剣＋赤い触手）
  out["blasphemous_blade_3d.png"] = createSheet(
    C("#9c7028"), C("#ffd770"), C("#d9a941"), C("#3d1c15"), C("#ff3b28"),
    (cv) => {
      // Zone D を触手専用赤テクスチャに
      cv.fillGradientRect(64, 64, 64, 64, C("#8c0f18"), C("#ff3b2e"));
      for (let y = 68; y < 124; y += 8) {
        cv.drawLine(64, y, 127, y + 4, C("#ff7755"), 2);
      }
      cv.drawLine(6, 10, 28, 45, C("#d91e2a"), 3);
    }
  );
  // 10. 神の遺剣（黄金二重螺旋）
  out["sacred_relic_sword_3d.png"] = createSheet(
    C("#e6b63c"), C("#fff9c7"), C("#fff0a8"), C("#8f6b22"), C("#ffffff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#ffd866"), C("#ffffff"));
      for (let i = 0; i < 64; i += 8) {
        cv.drawLine(0, i, 63, i + 6, C("#ffffff"), 2);
      }
    }
  );
  // 11. マリケスの黒き剣（赤黒ルーン）
  out["malikeths_black_blade_3d.png"] = createSheet(
    C("#18141c"), C("#332938"), C("#c99d3b"), C("#120e14"), C("#ff2e26"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#6e090f"), C("#ff3629"));
      // 運命の死のルーン刻み
      for (let y = 8; y < 56; y += 12) {
        cv.drawLine(6, y, 28, y + 6, C("#ff2b24"), 2);
        cv.drawLine(28, y, 6, y + 6, C("#ff6644"), 1);
      }
    }
  );
  // 12. モーグウィンの聖槍（三叉聖槍）
  out["mohgwyns_sacred_spear_3d.png"] = createSheet(
    C("#6e0b16"), C("#e82339"), C("#cfa144"), C("#2e1618"), C("#ff5e6c"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#b51224"), C("#ff4757"));
      cv.drawCircleRing(96, 32, 14, 3, C("#ff2e43"));
    }
  );
  // 13. グランサクスの雷（紅雷槍）
  out["bolt_of_gransax_3d.png"] = createSheet(
    C("#8f6232"), C("#e3ad54"), C("#c99742"), C("#4d331b"), C("#ff3329"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#9c1118"), C("#ff4733"));
      cv.drawLine(68, 70, 120, 120, C("#ffd1b8"), 3);
      cv.drawLine(120, 70, 68, 120, C("#ff2e24"), 2);
    }
  );
  // 14. 夜と炎の剣（青・赤の二色領域）
  out["sword_of_night_and_flame_3d.png"] = createSheet(
    C("#707d91"), C("#e3ebf5"), C("#d9b048"), C("#1e1a26"), C("#fff0a8"),
    (cv) => {
      // Zone D 左半分: 青（夜）、右半分: 赤（炎）
      cv.fillGradientRect(64, 64, 32, 64, C("#104ea8"), C("#4de1ff"));
      cv.fillGradientRect(96, 64, 32, 64, C("#a81810"), C("#ff7733"));
      cv.drawLine(10, 0, 10, 63, C("#33ccff"), 2);
      cv.drawLine(14, 0, 14, 63, C("#ff5522"), 2);
    }
  );
  // 15. エレオノーラの双薙刀
  out["eleonoras_poleblade_3d.png"] = createSheet(
    C("#5c0916"), C("#e0243d"), C("#cf9f42"), C("#2e1e19"), C("#ff6b7a"),
    (cv) => {
      cv.drawLine(0, 20, 63, 24, C("#ff2942"), 2);
      cv.drawLine(0, 44, 63, 40, C("#ff2942"), 2);
    }
  );
  // 16. 猟犬の長牙
  out["bloodhounds_fang_3d.png"] = createSheet(
    C("#444a54"), C("#cdd6e0"), C("#6e6966"), C("#241f1c"), C("#c41e2e"),
    (cv) => {
      for (let y = 10; y < 56; y += 11) {
        cv.drawLine(2, y, 24, y + 3, C("#9e1925"), 1.5);
      }
    }
  );

  return out;
}

// ==========================================
// 5. 防具レイヤー (64x32 x 2) & カスタム兜 (64x64) テクスチャ
// ==========================================
export function generateArmorLayerTextures() {
  const out = {};

  const sets = {
    raging_wolf: {
      plate: C("#6f7987"),
      dark: C("#3b424d"),
      trim: C("#c9b896"),
      cloth: C("#4a3a35"),
      accent: C("#eef4fc"),
      eye: C("#80eaff"),
      plume: C("#e6ecf5"),
    },
    radahn: {
      plate: C("#bd9235"),
      dark: C("#634514"),
      trim: C("#f5d778"),
      cloth: C("#7a151b"),
      accent: C("#ffea9e"),
      eye: C("#ff9e33"),
      plume: C("#d62222"),
    },
    malenia: {
      plate: C("#d4ad44"),
      dark: C("#78591a"),
      trim: C("#fff0a8"),
      cloth: C("#6e1820"),
      accent: C("#ffe47a"),
      eye: C("#ffb355"),
      plume: C("#e8c35f"),
    },
    maliketh_armor: {
      plate: C("#1c1921"),
      dark: C("#0c0a0e"),
      trim: C("#c79b3a"),
      cloth: C("#261c20"),
      accent: C("#ff332b"),
      eye: C("#ff2924"),
      plume: C("#d4d9e3"),
    },
    snow_witch: {
      plate: C("#e1ebf5"),
      dark: C("#8ca4bf"),
      trim: C("#a8d6f0"),
      cloth: C("#c8d9eb"),
      accent: C("#6ce3ff"),
      eye: C("#7ae8ff"),
      plume: C("#f2f7fc"),
    },
    crucible: {
      plate: C("#9c4c27"),
      dark: C("#522411"),
      trim: C("#d98b48"),
      cloth: C("#662918"),
      accent: C("#ffd075"),
      eye: C("#ffaa3b"),
      plume: C("#b55c32"),
    },
  };

  for (const [setId, p] of Object.entries(sets)) {
    // layer_1 (64x32): 胸・腕・ブーツ
    {
      const cv = new Canvas(64, 32);
      // 兜領域 (0..32, 0..16)
      cv.fillGradientRect(0, 0, 32, 16, p.plate, p.dark);
      cv.drawLine(0, 10, 31, 10, p.trim, 1);
      // 胸当て領域 (16..40, 16..32)
      cv.fillGradientRect(16, 16, 24, 16, p.plate, p.dark);
      cv.fillRect(21, 20, 6, 10, mixColor(p.plate, p.trim, 0.25));
      cv.drawLine(24, 19, 24, 30, p.trim, 1);
      cv.drawLine(16, 27, 39, 27, p.trim, 1); // ベルト
      cv.fillRect(32, 20, 8, 12, p.cloth); // 背面マント
      // 腕領域 (40..56, 16..32)
      cv.fillGradientRect(40, 16, 16, 16, p.plate, p.dark);
      cv.fillRect(40, 20, 16, 3, p.trim); // 肩甲
      // ブーツ領域 (0..16, 16..32)
      cv.fillGradientRect(0, 16, 16, 16, p.dark, p.plate);
      cv.drawLine(0, 26, 15, 26, p.trim, 1);
      cv.addNoise(311, 7);
      out[`${setId}_layer_1.png`] = cv.toPngBuffer();
    }

    // layer_2 (64x32): 腰・脚（レギンス）
    {
      const cv = new Canvas(64, 32);
      cv.fillGradientRect(16, 16, 24, 16, p.cloth, p.dark);
      cv.drawLine(16, 21, 39, 21, p.trim, 2);
      cv.fillGradientRect(0, 16, 16, 16, p.plate, p.dark);
      cv.drawLine(0, 24, 15, 24, p.trim, 1);
      cv.addNoise(312, 7);
      out[`${setId}_layer_2.png`] = cv.toPngBuffer();
    }

    // helmet_3d (64x64): カスタム 3D 兜モデル用テクスチャ
    {
      const cv = new Canvas(64, 64);
      // 兜本体領域 (0..35, 0..31)
      cv.fillGradientRect(0, 0, 36, 32, p.plate, p.dark);
      // フロント顔面 (9..17, 9..17)
      cv.fillRect(9, 13, 9, 2, C("#0d0f14")); // 目スリット
      cv.setPixel(11, 13, p.eye);
      cv.setPixel(15, 13, p.eye);
      cv.drawLine(13, 9, 13, 17, p.trim, 1); // 鼻筋装飾
      // 装飾パーツ・翼・角 (36..63, 0..31)
      cv.fillGradientRect(36, 0, 28, 32, p.trim, p.accent);
      // 立て髪・ブリム・毛皮領域 (0..63, 32..63)
      cv.fillGradientRect(0, 32, 32, 32, p.plume, mixColor(p.plume, p.dark, 0.25));
      for (let x = 2; x < 30; x += 4) {
        cv.drawLine(x, 32, x, 63, mixColor(p.plume, C("#ffffff"), 0.25), 1);
      }
      cv.fillGradientRect(32, 32, 32, 32, p.cloth, p.trim);
      cv.addNoise(313, 6);
      out[`${setId}_helmet_3d.png`] = cv.toPngBuffer();
    }
  }

  return out;
}

export function generateBlockTextures() {
  const out = {};

  {
    const cv = new Canvas(32, 32);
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

  out["altar_margit.png"] = makeAltar(C("#3b3a44"), C("#232229"), C("#d4a43b"), C("#ffe178"));
  out["altar_maliketh.png"] = makeAltar(C("#292226"), C("#141013"), C("#b81d24"), C("#ff3b3f"));
  out["altar_elden_beast.png"] = makeAltar(C("#18213d"), C("#0c1124"), C("#f0c654"), C("#fff4b3"));

  return out;
}

// ==========================================
// 6. エンティティテクスチャ
//    雑魚9種: 128x128 独立UV
//    ボス3体: 256x256 独立UV
// ==========================================
export function generateEntityTextures() {
  const out = {};

  // 雑魚共通 128x128 独立UV シート生成
  // [0..47, 0..31]: 胴体 / [48..95, 0..31]: 頭部 / [96..127, 0..31]: 飾角羽
  // [0..47, 32..63]: マント / [48..95, 32..63]: 腕肩 / [96..127, 32..63]: 脚
  // [0..63, 64..127]: 武器1 / [64..127, 64..127]: 盾・副武器・発光装飾
  const makeMinion128 = ({ armor, trim, cloth, skin, eye, plume, weapon, shield, custom }) => {
    const cv = new Canvas(128, 128);
    // 胴体
    cv.fillGradientRect(0, 0, 48, 32, armor, mixColor(armor, C("#09090d"), 0.38));
    cv.drawLine(0, 14, 47, 14, trim, 2);
    cv.drawLine(14, 0, 14, 31, trim, 1);
    // 頭部 (front at 56..63, 8..15)
    cv.fillGradientRect(48, 0, 48, 32, skin ?? armor, mixColor(skin ?? armor, C("#050508"), 0.45));
    cv.fillRect(56, 11, 8, 2, C("#08090c")); // 目スリット
    cv.fillRect(57, 11, 2, 2, eye);
    cv.fillRect(61, 11, 2, 2, eye);
    // 頭飾り/角/羽
    cv.fillGradientRect(96, 0, 32, 32, plume ?? trim, mixColor(plume ?? trim, C("#ffffff"), 0.2));
    // マント
    cv.fillGradientRect(0, 32, 48, 32, cloth, mixColor(cloth, C("#070709"), 0.4));
    cv.drawLine(0, 56, 47, 56, trim, 1);
    // 腕・肩甲
    cv.fillGradientRect(48, 32, 48, 32, armor, trim);
    // 脚
    cv.fillGradientRect(96, 32, 32, 32, mixColor(armor, C("#0c0c10"), 0.25), trim);
    // 主武器
    cv.fillGradientRect(0, 64, 64, 64, weapon, trim);
    cv.drawLine(0, 96, 63, 96, mixColor(weapon, C("#ffffff"), 0.45), 2);
    // 副武器・盾
    cv.fillGradientRect(64, 64, 64, 64, shield ?? weapon, trim);
    cv.drawCircleRing(96, 96, 16, 2, trim);

    if (custom) custom(cv);
    cv.addNoise(55, 7);
    return cv.toPngBuffer();
  };

  // (1) 失地騎士
  out["banished_knight.png"] = makeMinion128({
    armor: C("#707985"),
    trim: C("#c8b688"),
    cloth: C("#6e1f26"),
    eye: C("#7df5ff"),
    plume: C("#ebf2fa"),
    weapon: C("#cdd7e2"),
    shield: C("#4a525e"),
  });

  // (2) 忌み潰し
  out["omenkiller.png"] = makeMinion128({
    armor: C("#3b2d29"),
    trim: C("#8c6244"),
    cloth: C("#261c1a"),
    skin: C("#6b5952"),
    eye: C("#ff7722"),
    plume: C("#b8a88a"),
    weapon: C("#8c96a1"),
    shield: C("#8f1c24"),
  });

  // (3) 腐敗の騎士
  out["cleanrot_knight.png"] = makeMinion128({
    armor: C("#c7a246"),
    trim: C("#f2d57e"),
    cloth: C("#781a24"),
    eye: C("#ff4733"),
    plume: C("#a81c29"),
    weapon: C("#e8c358"),
    shield: C("#b54332"),
  });

  // (4) 坩堝の騎士
  out["crucible_knight.png"] = makeMinion128({
    armor: C("#964a26"),
    trim: C("#d98b48"),
    cloth: C("#5c2414"),
    eye: C("#ffaa33"),
    plume: C("#c46936"),
    weapon: C("#b86b3a"),
    shield: C("#78371c"),
    custom: (cv) => {
      // 盾に樹の紋章
      cv.drawLine(96, 76, 96, 116, C("#ffd27a"), 2);
      cv.drawLine(82, 92, 110, 92, C("#ffd27a"), 1);
    },
  });

  // (5) しろがね人
  out["albinauric.png"] = makeMinion128({
    armor: C("#555e66"),
    trim: C("#8f9ba6"),
    cloth: C("#3b4a5e"),
    skin: C("#b8c2c9"),
    eye: C("#f2f7fa"),
    plume: C("#9ea8b3"),
    weapon: C("#6b4c32"),
    shield: C("#555e66"),
    custom: (cv) => {
      // 大きな丸い目
      cv.fillRect(55, 10, 3, 3, C("#10141a"));
      cv.fillRect(62, 10, 3, 3, C("#10141a"));
      cv.setPixel(56, 11, C("#ffffff"));
      cv.setPixel(63, 11, C("#ffffff"));
    },
  });

  // (6) ゴドリック兵
  out["godrick_soldier.png"] = makeMinion128({
    armor: C("#4a6646"),
    trim: C("#d9b348"),
    cloth: C("#7a1f24"),
    skin: C("#8f969e"),
    eye: C("#ffd56b"),
    plume: C("#d9b348"),
    weapon: C("#b8c2cc"),
    shield: C("#3d5c3b"),
    custom: (cv) => {
      // 胸に黄金の獅子紋
      cv.fillCircle(14, 14, 4, C("#f0c654"));
    },
  });

  // (7) レアルカリア輝石魔術師
  out["glintstone_sorcerer.png"] = makeMinion128({
    armor: C("#222b52"),
    trim: C("#5ec7e6"),
    cloth: C("#171e3b"),
    skin: C("#96a3b3"), // 青白い石仮面
    eye: C("#4de8ff"),
    plume: C("#2cb6e0"),
    weapon: C("#4d3623"),
    shield: C("#3de8ff"),
    custom: (cv) => {
      cv.drawGlow(96, 96, 22, [60, 235, 255, 210]);
    },
  });

  // (8) 黒き刃の刺客
  out["black_knife_assassin.png"] = makeMinion128({
    armor: C("#2e313b"),
    trim: C("#8992a6"),
    cloth: C("#171921"),
    skin: C("#1c1f29"),
    eye: C("#ff4747"),
    plume: C("#596070"),
    weapon: C("#1f161b"),
    shield: C("#ff2e2b"),
    custom: (cv) => {
      // 黒き刃の赤い死ルーン筋
      cv.drawLine(0, 72, 63, 118, C("#ff2b24"), 2);
      cv.drawGlow(32, 96, 18, [255, 40, 40, 140]);
    },
  });

  // (9) 生き壺
  out["living_jar.png"] = makeMinion128({
    armor: C("#8c5e3c"),
    trim: C("#d9a954"),
    cloth: C("#6b4428"),
    skin: C("#9c1f25"), // 赤いワックスの蓋
    eye: C("#ffd56b"),
    plume: C("#b3242b"),
    weapon: C("#9c6b46"),
    shield: C("#8c5e3c"),
    custom: (cv) => {
      // 壺の帯模様と黄金紋
      cv.fillGradientRect(0, 0, 48, 32, C("#946441"), C("#6e472b"));
      cv.drawLine(0, 8, 47, 8, C("#d9a954"), 2);
      cv.drawLine(0, 24, 47, 24, C("#d9a954"), 2);
      cv.drawCircleRing(20, 16, 5, 1.5, C("#f0c654"));
      // 蓋は深紅の封印ワックス
      cv.fillGradientRect(48, 0, 48, 32, C("#a81e24"), C("#6e1015"));
      cv.drawCircleRing(60, 12, 4, 1, C("#d9a954"));
    },
  });

  // ==========================================
  // ボス3体: 256x256 高精細独立UV
  // ==========================================
  // 1. 忌み鬼、マルギット (256x256)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 胴体王衣
    cv.fillGradientRect(0, 0, 96, 64, C("#544b42"), C("#29231e"));
    for (let y = 8; y < 60; y += 10) {
      cv.drawLine(0, y, 95, y, C("#756756"), 1);
    }
    // [96..191, 0..63] 頭部・角・髭
    cv.fillGradientRect(96, 0, 96, 64, C("#6b5c50"), C("#3d332c"));
    cv.fillRect(108, 18, 6, 4, C("#ffbe3b")); // 片目の黄金光
    cv.fillRect(124, 18, 6, 4, C("#2b211a"));
    // 角用サブ領域 [160..191, 0..63]
    cv.fillGradientRect(160, 0, 32, 64, C("#c7b695"), C("#70624d"));
    // [0..127, 64..127] ボロマント多層
    cv.fillGradientRect(0, 64, 128, 64, C("#5e4d3d"), C("#261d17"));
    for (let x = 4; x < 124; x += 12) {
      cv.drawLine(x, 64, x + 6, 127, C("#3b2d23"), 2);
    }
    // [0..127, 128..191] 腕・脚・忌み尻尾
    cv.fillGradientRect(0, 128, 128, 64, C("#4d4239"), C("#261f1a"));
    // [192..255, 0..127] 呪いの杖
    cv.fillGradientRect(192, 0, 64, 128, C("#6b4c30"), C("#362415"));
    cv.drawLine(200, 0, 200, 127, C("#8c6542"), 2);
    // [128..255, 128..255] 黄金の光剣
    cv.fillGradientRect(128, 128, 128, 128, C("#ffe366"), C("#ff9e14"));
    cv.drawGlow(192, 192, 54, [255, 240, 140, 200]);
    cv.addNoise(303, 8);
    out["margit.png"] = cv.toPngBuffer();
  }

  // 2. 黒き剣のマリケス (256x256)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 黒金重鎧
    cv.fillGradientRect(0, 0, 96, 64, C("#1b1921"), C("#09080c"));
    for (let y = 6; y < 60; y += 10) {
      cv.drawLine(0, y, 95, y, C("#c99d3b"), 2);
    }
    // [96..191, 0..63] 獣仮面・牙・耳
    cv.fillGradientRect(96, 0, 96, 64, C("#1f1d24"), C("#0c0a0e"));
    cv.drawLine(96, 10, 191, 10, C("#d9ad45"), 2);
    cv.fillRect(112, 20, 6, 4, C("#ff2424"));
    cv.fillRect(128, 20, 6, 4, C("#ff2424"));
    // [0..127, 64..127] 多層ボロマント
    cv.fillGradientRect(0, 64, 128, 64, C("#2a2024"), C("#120c0f"));
    // [0..127, 128..191] 腕・獣脚
    cv.fillGradientRect(0, 128, 128, 64, C("#19171e"), C("#0b0a0d"));
    cv.drawLine(0, 144, 127, 144, C("#c99d3b"), 2);
    // [128..255, 128..255] 白銀の鬣
    cv.fillGradientRect(128, 128, 128, 128, C("#e4ebf5"), C("#8e99a8"));
    for (let x = 132; x < 252; x += 6) {
      cv.drawLine(x, 128, x - 3, 255, C("#ffffff"), 1);
    }
    // [192..255, 0..127] 巨大な黒き剣（赤黒ルーン）
    cv.fillGradientRect(192, 0, 64, 128, C("#170b0f"), C("#4d0a12"));
    cv.drawLine(224, 0, 224, 127, C("#ff332b"), 4);
    for (let y = 12; y < 120; y += 14) {
      cv.drawLine(204, y, 244, y + 8, C("#ff5533"), 2);
    }
    cv.addNoise(404, 6);
    out["maliketh.png"] = cv.toPngBuffer();
  }

  // 3. エルデの獣 (256x256: 深宇宙星雲 + 黄金神経脈 + 黄金聖剣)
  {
    const cv = new Canvas(256, 256);
    // [0..191, 0..127] 深宇宙星雲ボディ・首・頭部
    cv.fillGradientRect(0, 0, 192, 256, C("#080d26"), C("#18295c"));
    for (let i = 0; i < 48; i++) {
      const gx = (i * 47 + 19) % 184;
      const gy = (i * 67 + 13) % 244;
      cv.drawGlow(gx, gy, 22, [85, 155, 255, 75]);
    }
    // 黄金の神経脈と交差大ルーンコア [0..95, 64..127]
    for (let y = 12; y < 244; y += 20) {
      cv.drawLine(8, y, 180, y + 10, C("#ffd966"), 1.5);
    }
    cv.drawCircleRing(48, 96, 18, 2, C("#ffe885"));
    cv.drawCircleRing(36, 108, 14, 2, C("#ffd048"));
    cv.drawCircleRing(60, 108, 14, 2, C("#ffd048"));
    cv.drawGlow(48, 96, 26, [255, 225, 100, 145]);

    // 星屑
    for (let i = 0; i < 240; i++) {
      const sx = (i * 53 + 11) % 190;
      const sy = (i * 89 + 17) % 250;
      cv.setPixel(sx, sy, i % 3 === 0 ? C("#fff7b8") : C("#9be8ff"));
    }

    // [192..255, 0..255] 黄金の二重螺旋聖剣 & 翼ヒレ端光
    cv.fillGradientRect(192, 0, 64, 256, C("#fff7b2"), C("#f2ae2e"));
    cv.drawGlow(224, 128, 36, [255, 240, 150, 160]);
    for (let y = 8; y < 248; y += 16) {
      cv.drawLine(196, y, 252, y + 8, C("#ffffff"), 2);
    }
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
