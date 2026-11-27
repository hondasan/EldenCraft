import { Canvas, hexToRgba, mixColor } from "./png.mjs";

const C = hexToRgba;

export function generatePackIcon() {
  const cv = new Canvas(128, 128);
  cv.fillGradientRect(0, 0, 128, 128, C("#090b16"), C("#1b130a"));
  cv.drawGlow(64, 64, 58, [225, 175, 55, 95]);
  cv.drawGlow(64, 64, 34, [255, 215, 95, 110]);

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

// ==========================================
// 64x64 ピクセルアート用 ヘルパー（黒アウトライン＋背景グロウ合成）
// ==========================================
function addDarkOutline(fg, outlineColor = [10, 10, 14, 248]) {
  const w = fg.width;
  const h = fg.height;
  const toOutline = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [, , , a] = fg.getPixel(x, y);
      if (a >= 100) continue;
      let touch = false;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const [, , , na] = fg.getPixel(x + dx, y + dy);
        if (na >= 140) {
          touch = true;
          break;
        }
      }
      if (touch) toOutline.push([x, y]);
    }
  }
  for (const [x, y] of toOutline) {
    fg.setPixel(x, y, outlineColor);
  }
}

function renderIcon64(glowFn, drawFn) {
  const bg = new Canvas(64, 64);
  if (glowFn) glowFn(bg);
  const fg = new Canvas(64, 64);
  drawFn(fg);
  addDarkOutline(fg);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const p = fg.getPixel(x, y);
      if (p[3] > 0) bg.setPixel(x, y, p);
    }
  }
  return bg.toPngBuffer();
}

function drawSwordBlade64(cv, opts) {
  const {
    handleMain,
    handleTrim,
    guardMain,
    guardAccent,
    bladeDark,
    bladeMid,
    bladeEdge,
    fullerColor,
    halfWidth = 2.6,
    curved = 0,
    steps = 56,
    startT = 0,
    endBlade = 1,
    pommelRadius = 2.6,
  } = opts;

  // 柄 (8,56) -> (20,44)
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const x = 9 + t * 11;
    const y = 55 - t * 11;
    cv.fillCircle(x, y, 1.8, i % 4 === 0 ? handleTrim : handleMain);
  }
  // 柄頭
  cv.fillCircle(8.5, 55.5, pommelRadius, guardMain);
  cv.fillCircle(8.0, 55.0, Math.max(1, pommelRadius * 0.45), guardAccent);

  // 鍔（クロスガード）
  cv.drawLine(14, 38, 26, 50, guardMain, 4);
  cv.drawLine(14.5, 38.5, 25.5, 49.5, guardAccent, 1.5);

  // 刀身 (21,43) -> (55,9)
  for (let i = Math.round(startT * steps); i <= Math.round(endBlade * steps); i++) {
    const t = i / steps;
    const taper = t > 0.84 ? Math.max(0.22, (1 - t) / 0.16) : 1.0;
    const w = halfWidth * taper;
    const curveShift = curved ? Math.sin(t * Math.PI) * curved : 0;
    const cx = 21 + t * 34 - curveShift * 0.7;
    const cy = 43 - t * 34 - curveShift * 0.7;
    // 対角垂直方向: (-1, -1) が刃側、(1, 1) が峰側
    for (let o = -w; o <= w; o += 0.5) {
      const px = cx + o * 0.707;
      const py = cy + o * 0.707;
      let col = bladeMid;
      if (o < -w * 0.45) col = bladeEdge;
      else if (o > w * 0.45) col = bladeDark;
      else if (fullerColor && Math.abs(o) < 0.7 && t < 0.8) col = fullerColor;
      cv.fillCircle(px, py, 0.85, col);
    }
  }
}

// ==========================================
// 64x64 防具アイコン描画ヘルパー
// ==========================================
function drawArmorIcon64(slotKind, palette) {
  return renderIcon64(
    (bg) => {
      if (palette.glow) bg.drawGlow(32, 32, 26, palette.glow);
    },
    (cv) => {
      const { main, dark, trim, accent } = palette;
      const light = mixColor(main, C("#ffffff"), 0.28);

      if (slotKind === "helmet") {
        if (palette.isWitchHat) {
          // 雪魔女のつば広帽子 (64x64)
          for (let y = 39; y <= 46; y++) {
            const t = (y - 39) / 7;
            cv.fillRect(8, y, 48, 1, mixColor(main, dark, t * 0.6));
          }
          cv.fillRect(18, 22, 28, 17, main);
          cv.fillGradientRect(20, 22, 24, 15, light, main);
          cv.fillRect(23, 13, 18, 10, main);
          cv.fillRect(29, 7, 15, 7, mixColor(main, accent, 0.22));
          cv.drawLine(18, 38, 45, 38, trim, 2);
          cv.fillCircle(32, 30, 2.5, accent);
        } else if (palette.isWhiteMask) {
          // 白面（不気味な蒼白仮面＋黒フード）
          cv.fillGradientRect(18, 16, 28, 32, C("#1b1a20"), C("#0c0b0f"));
          cv.fillGradientRect(21, 18, 22, 26, C("#eef2f8"), C("#aeb6c4"));
          cv.fillRect(24, 27, 5, 3, C("#15161c"));
          cv.fillRect(35, 27, 5, 3, C("#15161c"));
          cv.fillRect(26, 28, 2, 1, C("#ff4757"));
          cv.fillRect(36, 28, 2, 1, C("#ff4757"));
          cv.drawLine(32, 20, 32, 41, C("#8e96a6"), 1.5);
          cv.drawLine(25, 36, 39, 36, C("#757e8c"), 1.5);
          cv.fillCircle(26, 38, 1.5, C("#b51728"));
        } else if (palette.isHood) {
          // 黒き刃の頭巾＆半透明青銀ベール
          cv.fillGradientRect(17, 15, 30, 34, light, dark);
          cv.fillGradientRect(21, 22, 22, 20, C("#11141c"), C("#090b10"));
          cv.fillRect(25, 30, 4, 2, accent);
          cv.fillRect(35, 30, 4, 2, accent);
          cv.drawLine(17, 25, 32, 14, trim, 2);
          cv.drawLine(46, 25, 32, 14, trim, 2);
          cv.drawLine(20, 46, 44, 46, trim, 2);
        } else {
          // 兜本体
          cv.fillGradientRect(18, 18, 28, 30, light, dark);
          cv.fillGradientRect(20, 20, 24, 26, main, dark);
          cv.fillRect(22, 31, 20, 4, C("#0e1015")); // 目スリット
          cv.fillRect(25, 32, 4, 2, accent);
          cv.fillRect(35, 32, 4, 2, accent);
          cv.drawLine(32, 18, 32, 47, trim, 2);
          cv.drawLine(19, 44, 44, 44, trim, 2);

          if (palette.plume === "white") {
            cv.drawLine(30, 14, 52, 34, C("#f2f6ff"), 5);
            cv.drawLine(32, 16, 48, 32, C("#cfd8e6"), 2);
          } else if (palette.plume === "gold_crest") {
            cv.fillRect(29, 10, 6, 9, trim);
            cv.drawLine(32, 11, 53, 32, C("#f2f6ff"), 5);
            cv.drawLine(33, 13, 49, 29, C("#ffffff"), 2);
          } else if (palette.plume === "red") {
            cv.drawLine(31, 10, 54, 34, C("#d92626"), 6);
            cv.drawLine(32, 12, 50, 31, C("#ff4d4d"), 2);
            cv.drawLine(12, 20, 18, 9, trim, 4);
            cv.drawLine(51, 20, 45, 9, trim, 4);
          } else if (palette.plume === "wings") {
            cv.drawLine(6, 12, 18, 28, trim, 4);
            cv.drawLine(9, 17, 18, 30, light, 2);
            cv.drawLine(57, 12, 45, 28, trim, 4);
            cv.drawLine(54, 17, 45, 30, light, 2);
          } else if (palette.plume === "beast") {
            cv.drawLine(17, 20, 12, 8, trim, 3);
            cv.drawLine(46, 20, 51, 8, trim, 3);
            cv.drawLine(25, 42, 39, 42, trim, 2);
          } else if (palette.plume === "wolf") {
            cv.fillRect(24, 38, 16, 9, main);
            cv.drawLine(18, 20, 14, 7, main, 3.5);
            cv.drawLine(45, 20, 49, 7, main, 3.5);
            cv.drawLine(26, 43, 38, 43, trim, 2);
          } else if (palette.plume === "horns") {
            cv.drawLine(18, 19, 12, 6, trim, 4);
            cv.drawLine(45, 19, 51, 6, trim, 4);
            cv.fillRect(30, 7, 4, 11, trim);
          } else if (palette.plume === "bull_horns") {
            cv.drawLine(18, 24, 8, 18, trim, 4);
            cv.drawLine(8, 18, 14, 7, light, 3.5);
            cv.drawLine(45, 24, 55, 18, trim, 4);
            cv.drawLine(55, 18, 49, 7, light, 3.5);
          }
        }
      } else if (slotKind === "chestplate") {
        // 重厚チェストプレート＆肩甲
        cv.fillGradientRect(14, 15, 36, 37, light, dark);
        cv.fillGradientRect(16, 17, 32, 33, main, dark);
        cv.fillRect(8, 16, 10, 18, trim);
        cv.fillRect(46, 16, 10, 18, trim);
        cv.drawLine(9, 20, 16, 20, light, 2);
        cv.drawLine(47, 20, 54, 20, light, 2);
        // 首元くり抜き
        cv.fillRect(26, 14, 12, 6, C("#00000000"));
        cv.drawLine(32, 22, 32, 49, trim, 3);
        cv.drawLine(16, 29, 47, 29, trim, 2);
        cv.drawLine(16, 40, 47, 40, dark, 2);
        cv.fillCircle(32, 29, 3.5, accent);
      } else if (slotKind === "leggings") {
        // 脚甲・グリーヴ
        cv.fillGradientRect(16, 12, 32, 11, trim, dark);
        cv.fillGradientRect(16, 23, 14, 30, light, dark);
        cv.fillGradientRect(34, 23, 14, 30, light, dark);
        cv.drawLine(23, 24, 23, 52, dark, 2);
        cv.drawLine(41, 24, 41, 52, dark, 2);
        cv.fillRect(17, 34, 12, 6, trim);
        cv.fillRect(35, 34, 12, 6, trim);
        cv.fillRect(20, 35, 6, 4, accent);
        cv.fillRect(38, 35, 6, 4, accent);
      } else {
        // 具足・ガントレットブーツ
        cv.fillGradientRect(12, 24, 16, 24, light, dark);
        cv.fillRect(10, 44, 20, 8, dark);
        cv.fillGradientRect(36, 24, 16, 24, light, dark);
        cv.fillRect(34, 44, 20, 8, dark);
        cv.drawLine(12, 27, 27, 27, trim, 3);
        cv.drawLine(36, 27, 51, 27, trim, 3);
        cv.drawLine(12, 36, 27, 36, trim, 2);
        cv.drawLine(36, 36, 51, 36, trim, 2);
        cv.fillCircle(20, 36, 2, accent);
        cv.fillCircle(44, 36, 2, accent);
      }
    }
  );
}

// ==========================================
// 1. 全24武器 + コア5種 + 防具24種 アイコン (すべて 64x64)
// ==========================================
export function generateItemTextures() {
  const out = {};

  // (1) 名刀月隠
  out["moonveil.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 22, [75, 205, 255, 95]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#1f2438"),
        handleTrim: C("#d7b85e"),
        guardMain: C("#d9b85a"),
        guardAccent: C("#fff0a8"),
        bladeDark: C("#213863"),
        bladeMid: C("#4a79b8"),
        bladeEdge: C("#aaf6ff"),
        fullerColor: C("#8ceeff"),
        halfWidth: 2.1,
        curved: 3.4,
      });
    }
  );

  // (2) 屍山血河
  out["rivers_of_blood.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 22, [215, 20, 45, 95]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#2c1117"),
        handleTrim: C("#8e252e"),
        guardMain: C("#8e252e"),
        guardAccent: C("#ff5e6c"),
        bladeDark: C("#4f0812"),
        bladeMid: C("#a81326"),
        bladeEdge: C("#ff4757"),
        fullerColor: C("#ff8a96"),
        halfWidth: 2.2,
        curved: 3.6,
      });
      cv.fillCircle(47, 24, 2.2, C("#ff2e43"));
      cv.fillCircle(34, 37, 1.8, C("#d9142b"));
    }
  );

  // (3) 暗月の大剣
  out["dark_moon_greatsword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [110, 230, 255, 100]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#1e3145"),
        handleTrim: C("#8cb7d9"),
        guardMain: C("#8cb7d9"),
        guardAccent: C("#e0fbff"),
        bladeDark: C("#347ca3"),
        bladeMid: C("#67c3e6"),
        bladeEdge: C("#ecfeff"),
        fullerColor: C("#b8f5ff"),
        halfWidth: 3.8,
      });
      // 三日月ガード先端
      cv.drawLine(14, 38, 12, 32, C("#b8e6ff"), 2.5);
      cv.drawLine(26, 50, 32, 52, C("#b8e6ff"), 2.5);
      for (let i = 0; i < 4; i++) {
        cv.drawLine(26 + i * 6, 38 - i * 6, 30 + i * 6, 36 - i * 6, C("#ffffff"), 1.2);
      }
    }
  );

  // (4) 星砕きの大剣
  out["starscourge_greatsword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [165, 80, 255, 95]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#2b211c"),
        handleTrim: C("#c59a47"),
        guardMain: C("#c59a47"),
        guardAccent: C("#ffe082"),
        bladeDark: C("#282133"),
        bladeMid: C("#4a3e5e"),
        bladeEdge: C("#c89cff"),
        fullerColor: C("#d9a8ff"),
        halfWidth: 4.8,
        curved: 2.6,
      });
      // 重力紋章
      cv.drawCircleRing(34, 30, 4.5, 1.5, C("#e0b8ff"));
      cv.drawLine(28, 36, 48, 16, C("#e8c8ff"), 1.5);
    }
  );

  // (5) マレニアの義手刀
  out["hand_of_malenia.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 22, [245, 200, 90, 85]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#7a592b"),
        handleTrim: C("#f2d06b"),
        guardMain: C("#e0b548"),
        guardAccent: C("#fff4b8"),
        bladeDark: C("#947022"),
        bladeMid: C("#d7ad48"),
        bladeEdge: C("#fff8cc"),
        fullerColor: C("#fff0a8"),
        halfWidth: 1.9,
        curved: 2.8,
      });
    }
  );

  // (6) 輝石の杖
  out["glintstone_staff.png"] = renderIcon64(
    (bg) => bg.drawGlow(46, 18, 18, [45, 225, 255, 130]),
    (cv) => {
      cv.drawLine(9, 55, 42, 22, C("#5c4430"), 4);
      cv.drawLine(10, 54, 41, 23, C("#856448"), 1.5);
      // 金冠爪
      cv.drawLine(38, 26, 46, 18, C("#d4af50"), 4.5);
      cv.drawLine(40, 16, 48, 10, C("#e8c566"), 2.5);
      cv.drawLine(48, 24, 54, 16, C("#e8c566"), 2.5);
      // 輝石結晶
      cv.fillCircle(48, 16, 6.2, C("#1aa6d9"));
      cv.fillCircle(47, 15, 3.8, C("#7ef4ff"));
      cv.fillCircle(46, 14, 1.8, C("#ffffff"));
    }
  );

  // (7) 蟻棘のレイピア
  out["antspur_rapier.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 20, [225, 70, 50, 85]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#513b2d"),
        handleTrim: C("#d99a4e"),
        guardMain: C("#c58a43"),
        guardAccent: C("#ffd18c"),
        bladeDark: C("#6b261b"),
        bladeMid: C("#a44332"),
        bladeEdge: C("#ff9270"),
        halfWidth: 1.5,
      });
      cv.drawCircleRing(20, 44, 5.0, 2.0, C("#d99a4e"));
      cv.drawLine(34, 30, 38, 24, C("#ff5e3a"), 2);
      cv.drawLine(44, 20, 48, 14, C("#ff5e3a"), 2);
    }
  );

  // (8) 断胴の大鉈
  out["executioners_greataxe.png"] = renderIcon64(
    (bg) => bg.drawGlow(42, 22, 20, [180, 30, 35, 75]),
    (cv) => {
      cv.drawLine(9, 55, 45, 19, C("#4b3527"), 4.5);
      cv.drawLine(10, 54, 44, 20, C("#6e4e3a"), 1.5);
      for (let x = 28; x <= 56; x++) {
        for (let y = 6; y <= 34; y++) {
          if (x + y >= 44 && x + y <= 72 && x - y >= 6) {
            const edge = x + y >= 68;
            const spine = x + y <= 48;
            cv.setPixel(x, y, edge ? C("#eef4fc") : spine ? C("#39404a") : C("#5e6875"));
          }
        }
      }
      cv.fillCircle(48, 22, 3.0, C("#a91922"));
    }
  );

  // (9) 冒涜の聖剣
  out["blasphemous_blade.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [235, 45, 25, 105]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#3b1a14"),
        handleTrim: C("#d9aa43"),
        guardMain: C("#d9aa43"),
        guardAccent: C("#ffe699"),
        bladeDark: C("#7a551c"),
        bladeMid: C("#b38436"),
        bladeEdge: C("#ffe18c"),
        halfWidth: 3.8,
      });
      // 絡みつく赤い触手
      cv.drawLine(25, 36, 33, 35, C("#d91e2a"), 2.5);
      cv.drawLine(33, 35, 35, 24, C("#ff3b30"), 2.5);
      cv.drawLine(35, 24, 48, 19, C("#d91e2a"), 2.5);
      cv.fillCircle(44, 15, 2.0, C("#ff6644"));
    }
  );

  // (10) 神の遺剣
  out["sacred_relic_sword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 25, [255, 225, 110, 120]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#8c6b22"),
        handleTrim: C("#fff0a8"),
        guardMain: C("#f5d76e"),
        guardAccent: C("#ffffff"),
        bladeDark: C("#c79522"),
        bladeMid: C("#f2c94c"),
        bladeEdge: C("#fffbe0"),
        halfWidth: 1.6,
      });
      // 二重螺旋
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const cx = 22 + t * 33;
        const cy = 42 - t * 33;
        const w = Math.sin(t * Math.PI * 4) * 3.8;
        cv.fillCircle(cx + w, cy + w, 1.3, C("#fff7bf"));
        cv.fillCircle(cx - w, cy - w, 1.3, C("#eab434"));
      }
    }
  );

  // (11) マリケスの黒き剣
  out["malikeths_black_blade.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [215, 25, 25, 105]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#1b171c"),
        handleTrim: C("#c99d3b"),
        guardMain: C("#c99d3b"),
        guardAccent: C("#ffe48c"),
        bladeDark: C("#120f14"),
        bladeMid: C("#221c26"),
        bladeEdge: C("#ff3b30"),
        fullerColor: C("#ff241c"),
        halfWidth: 4.5,
      });
      for (let i = 0; i < 4; i++) {
        cv.drawLine(26 + i * 6, 36 - i * 6, 31 + i * 6, 35 - i * 6, C("#ff6644"), 1.6);
      }
    }
  );

  // (12) モーグウィンの聖槍
  out["mohgwyns_sacred_spear.png"] = renderIcon64(
    (bg) => bg.drawGlow(46, 18, 20, [215, 20, 45, 115]),
    (cv) => {
      cv.drawLine(8, 56, 40, 24, C("#3d1c1e"), 4);
      cv.drawLine(34, 22, 42, 30, C("#d4a442"), 4);
      // 三叉穂先
      cv.drawLine(40, 24, 57, 7, C("#d92136"), 4);
      cv.drawLine(41, 23, 56, 8, C("#ff6b78"), 1.5);
      cv.drawLine(35, 20, 49, 6, C("#ff364a"), 3);
      cv.drawLine(44, 29, 58, 15, C("#ff364a"), 3);
    }
  );

  // (13) グランサクスの雷
  out["bolt_of_gransax.png"] = renderIcon64(
    (bg) => bg.drawGlow(42, 22, 22, [255, 50, 45, 115]),
    (cv) => {
      cv.drawLine(8, 56, 34, 30, C("#9c7238"), 4);
      cv.drawLine(28, 26, 38, 36, C("#e0a94f"), 4);
      // ジグザグ紅雷穂先
      cv.drawLine(34, 30, 42, 26, C("#ff3b30"), 4);
      cv.drawLine(42, 26, 44, 18, C("#ff7861"), 4);
      cv.drawLine(44, 18, 56, 8, C("#ff2424"), 4);
      cv.drawLine(42, 26, 55, 9, C("#ffd1b8"), 1.2);
    }
  );

  // (14) 夜と炎の剣
  out["sword_of_night_and_flame.png"] = renderIcon64(
    (bg) => {
      bg.drawGlow(30, 34, 18, [55, 180, 255, 90]);
      bg.drawGlow(42, 22, 18, [255, 80, 35, 90]);
    },
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#221f2b"),
        handleTrim: C("#e0b84f"),
        guardMain: C("#e0b84f"),
        guardAccent: C("#fff4b3"),
        bladeDark: C("#556070"),
        bladeMid: C("#949fb0"),
        bladeEdge: C("#eef6ff"),
        halfWidth: 2.7,
      });
      cv.fillCircle(18, 42, 2.8, C("#24b8ff"));
      cv.fillCircle(22, 46, 2.8, C("#ff4726"));
      cv.drawLine(25, 36, 46, 15, C("#33ccff"), 1.6);
      cv.drawLine(28, 39, 49, 18, C("#ff5522"), 1.6);
    }
  );

  // (15) エレオノーラの双薙刀
  out["eleonoras_poleblade.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 24, [215, 30, 50, 95]),
    (cv) => {
      cv.drawLine(19, 45, 45, 19, C("#452b20"), 3.8);
      cv.fillCircle(32, 32, 4.0, C("#d4a848"));
      cv.drawLine(43, 17, 47, 21, C("#d4a848"), 3);
      cv.drawLine(17, 43, 21, 47, C("#d4a848"), 3);
      // 上刃
      cv.drawLine(45, 19, 57, 7, C("#b51728"), 4.2);
      cv.drawLine(45, 18, 56, 7, C("#ff6677"), 1.5);
      // 下刃
      cv.drawLine(19, 45, 7, 57, C("#b51728"), 4.2);
      cv.drawLine(19, 46, 8, 57, C("#ff6677"), 1.5);
    }
  );

  // (16) 猟犬の長牙
  out["bloodhounds_fang.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 20, [190, 40, 45, 75]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#2a2320"),
        handleTrim: C("#8c8480"),
        guardMain: C("#706b68"),
        guardAccent: C("#b8b0aa"),
        bladeDark: C("#3b414a"),
        bladeMid: C("#67707d"),
        bladeEdge: C("#dce4ee"),
        fullerColor: C("#a81c28"),
        halfWidth: 3.6,
        curved: 4.5,
      });
      // 鉤状切先
      cv.drawLine(48, 8, 56, 12, C("#dce4ee"), 3.5);
    }
  );

  // === v3.0 新規 8 武器 (64x64) ===
  // (17) 黄金のハルバード
  out["golden_halberd.png"] = renderIcon64(
    (bg) => bg.drawGlow(40, 24, 22, [255, 215, 85, 100]),
    (cv) => {
      cv.drawLine(8, 56, 46, 18, C("#8c621d"), 4);
      cv.drawLine(9, 55, 45, 19, C("#d9a941"), 2);
      // 槍穂先
      cv.drawLine(44, 20, 57, 7, C("#ffe384"), 4);
      cv.drawLine(45, 19, 57, 7, C("#fffbe0"), 1.5);
      // 三日月大斧頭
      for (let x = 28; x <= 50; x++) {
        for (let y = 14; y <= 38; y++) {
          const d = Math.hypot(x - 42, y - 22);
          if (d >= 7 && d <= 16 && x + y >= 50 && x - y <= 24) {
            cv.setPixel(x, y, d >= 13.5 ? C("#fff5b8") : C("#d9a536"));
          }
        }
      }
      cv.fillCircle(42, 22, 3.2, C("#fff0a8"));
    }
  );

  // (18) ゴッドフレイの王斧
  out["axe_of_godfrey.png"] = renderIcon64(
    (bg) => bg.drawGlow(40, 24, 23, [235, 185, 75, 95]),
    (cv) => {
      cv.drawLine(8, 56, 48, 16, C("#5c3a1c"), 4.5);
      cv.drawLine(9, 55, 47, 17, C("#b5893d"), 1.8);
      // 両刃王斧（右刃は正常、左刃は欠け）
      for (let x = 24; x <= 57; x++) {
        for (let y = 6; y <= 40; y++) {
          const d = Math.hypot(x - 42, y - 22);
          if (d <= 16 && (x + y >= 48 && x + y <= 76)) {
            const isBrokenZone = x < 34 && y < 18;
            if (!isBrokenZone) {
              const edge = d >= 13.5;
              cv.setPixel(x, y, edge ? C("#fff0b3") : C("#b38436"));
            }
          }
        }
      }
      cv.fillCircle(42, 22, 3.5, C("#f5d76e"));
    }
  );

  // (19) 竜王の岩剣
  out["dragon_kings_cragblade.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 22, [255, 65, 50, 100]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#3b2824"),
        handleTrim: C("#b88a44"),
        guardMain: C("#78655c"),
        guardAccent: C("#ff5e4d"),
        bladeDark: C("#3a3438"),
        bladeMid: C("#685f66"),
        bladeEdge: C("#c9b8b0"),
        fullerColor: C("#ff3b30"),
        halfWidth: 3.1,
      });
      // 岩鱗のギザギザ＆紅雷脈
      for (let i = 0; i < 5; i++) {
        cv.fillCircle(26 + i * 6, 38 - i * 6, 2.2, C("#4e464b"));
        cv.drawLine(25 + i * 6, 39 - i * 6, 28 + i * 6, 35 - i * 6, C("#ff4733"), 1.5);
      }
    }
  );

  // (20) グレートソード
  out["greatsword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 22, [145, 160, 185, 70]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#2b211b"),
        handleTrim: C("#787c85"),
        guardMain: C("#555a64"),
        guardAccent: C("#a4acb8"),
        bladeDark: C("#2c313a"),
        bladeMid: C("#5c6370"),
        bladeEdge: C("#d8e0eb"),
        fullerColor: C("#8e97a6"),
        halfWidth: 5.2,
      });
    }
  );

  // (21) 慈悲の短剣
  out["misericorde.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 18, [255, 225, 130, 80]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#36261e"),
        handleTrim: C("#e0b84f"),
        guardMain: C("#e0b84f"),
        guardAccent: C("#fff4b3"),
        bladeDark: C("#6e7685"),
        bladeMid: C("#b8c2d1"),
        bladeEdge: C("#ffffff"),
        halfWidth: 1.5,
        startT: 0.0,
        endBlade: 0.78,
        pommelRadius: 2.2,
      });
    }
  );

  // (22) 死かき棒
  out["deaths_poker.png"] = renderIcon64(
    (bg) => bg.drawGlow(44, 20, 21, [115, 215, 255, 110]),
    (cv) => {
      cv.drawLine(8, 56, 46, 18, C("#2a2c33"), 4.2);
      cv.drawLine(9, 55, 45, 19, C("#545866"), 1.5);
      // 鉤状鳥嘴フック
      cv.drawLine(45, 19, 55, 9, C("#3d424d"), 4);
      cv.drawLine(45, 19, 38, 10, C("#4e5461"), 3.5);
      cv.drawLine(48, 22, 57, 26, C("#4e5461"), 3.5);
      // 青白い霊炎コア
      cv.fillCircle(47, 17, 3.8, C("#75d9ff"));
      cv.fillCircle(47, 17, 2.0, C("#f0fcff"));
    }
  );

  // (23) 翼の鎌
  out["winged_scythe.png"] = renderIcon64(
    (bg) => bg.drawGlow(38, 24, 22, [255, 240, 175, 95]),
    (cv) => {
      cv.drawLine(10, 56, 44, 22, C("#7a5c22"), 3.8);
      cv.drawLine(11, 55, 43, 23, C("#d9b44a"), 1.5);
      // 白翼装飾
      cv.drawLine(36, 28, 20, 14, C("#f2f6ff"), 4);
      cv.drawLine(34, 30, 16, 22, C("#dce4f2"), 3);
      cv.drawLine(32, 32, 18, 29, C("#c4d0e3"), 2.5);
      // 三日月鎌刃
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        const a = -0.35 + t * Math.PI * 0.72;
        const bx = 42 + Math.cos(a) * 16;
        const by = 22 - Math.sin(a) * 16;
        cv.fillCircle(bx, by, 2.6 * (1 - t * 0.55), t < 0.75 ? C("#dce4f0") : C("#ffffff"));
      }
    }
  );

  // (24) 遺跡の大剣
  out["ruins_greatsword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [155, 75, 255, 95]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#3b281c"),
        handleTrim: C("#d9a941"),
        guardMain: C("#c99d3b"),
        guardAccent: C("#ffe48c"),
        bladeDark: C("#2d2a33"),
        bladeMid: C("#544e5c"),
        bladeEdge: C("#968ea3"),
        fullerColor: C("#b86bff"),
        halfWidth: 5.5,
      });
      // 崩壊石のひび＆紫重力脈
      cv.drawLine(30, 34, 46, 18, C("#c882ff"), 2);
      cv.drawLine(35, 36, 39, 28, C("#e2b8ff"), 1.5);
      cv.drawLine(42, 26, 48, 22, C("#e2b8ff"), 1.5);
    }
  );

  // === v4.0 新規 9 武器 (64x64) ===
  // (25) 黄金律の聖印
  out["golden_order_seal.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 26, [255, 215, 80, 130]),
    (cv) => {
      cv.drawCircleRing(32, 32, 20, 3.5, C("#f2c244"));
      cv.drawCircleRing(32, 32, 20, 1.5, C("#fff7bf"));
      cv.drawLine(32, 10, 51, 44, C("#ffe384"), 2.5);
      cv.drawLine(51, 44, 13, 44, C("#ffe384"), 2.5);
      cv.drawLine(13, 44, 32, 10, C("#ffe384"), 2.5);
      cv.drawLine(32, 54, 13, 20, C("#f5cf60"), 2.0);
      cv.drawLine(13, 20, 51, 20, C("#f5cf60"), 2.0);
      cv.drawLine(51, 20, 32, 54, C("#f5cf60"), 2.0);
      cv.fillCircle(32, 32, 4.5, C("#ffffff"));
    }
  );

  // (26) 巨人の砕き
  out["giant_crusher.png"] = renderIcon64(
    (bg) => bg.drawGlow(40, 22, 24, [180, 190, 210, 85]),
    (cv) => {
      cv.drawLine(8, 56, 42, 22, C("#3b302a"), 5);
      cv.drawLine(9, 55, 41, 23, C("#6b5c52"), 2);
      // 巨大石鉄槌頭
      for (let x = 24; x <= 57; x++) {
        for (let y = 7; y <= 38; y++) {
          const u = (x - 40) * 0.707 - (y - 22) * 0.707;
          const v = (x - 40) * 0.707 + (y - 22) * 0.707;
          if (Math.abs(u) <= 13 && Math.abs(v) <= 9) {
            const edge = Math.abs(u) >= 11 || Math.abs(v) >= 7.5;
            cv.setPixel(x, y, edge ? C("#b8c2cf") : u < -3 ? C("#666e7a") : C("#444952"));
          }
        }
      }
      cv.drawLine(30, 16, 48, 30, C("#9ea8b8"), 2);
    }
  );

  // (27) 黒き刃
  out["black_knife.png"] = renderIcon64(
    (bg) => bg.drawGlow(38, 26, 20, [225, 35, 35, 110]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#1b191f"),
        handleTrim: C("#c99d3b"),
        guardMain: C("#b88d32"),
        guardAccent: C("#ffe48c"),
        bladeDark: C("#17141a"),
        bladeMid: C("#302a36"),
        bladeEdge: C("#ff3b30"),
        fullerColor: C("#ff2424"),
        halfWidth: 2.0,
        curved: 3.0,
        startT: 0.0,
        endBlade: 0.8,
        pommelRadius: 2.2,
      });
    }
  );

  // (28) マリカの槌
  out["marikas_hammer.png"] = renderIcon64(
    (bg) => bg.drawGlow(40, 24, 24, [255, 220, 95, 115]),
    (cv) => {
      cv.drawLine(8, 56, 42, 22, C("#3d332c"), 4.2);
      cv.drawLine(9, 55, 41, 23, C("#c99d3b"), 1.5);
      // 石槌頭＋黄金亀裂
      for (let x = 27; x <= 55; x++) {
        for (let y = 9; y <= 36; y++) {
          const u = (x - 41) * 0.707 - (y - 22) * 0.707;
          const v = (x - 41) * 0.707 + (y - 22) * 0.707;
          if (Math.abs(u) <= 11 && Math.abs(v) <= 7.5) {
            cv.setPixel(x, y, Math.abs(u) > 9 ? C("#736b63") : C("#36312e"));
          }
        }
      }
      cv.drawLine(34, 15, 48, 29, C("#ffe373"), 2.2);
      cv.drawLine(45, 13, 38, 30, C("#fff7bf"), 1.8);
      cv.fillCircle(41, 22, 2.8, C("#ffffff"));
    }
  );

  // (29) 王家のグレートソード
  out["royal_greatsword.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 28, 24, [105, 210, 255, 100]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#1f2433"),
        handleTrim: C("#b8c8e0"),
        guardMain: C("#8ea6c7"),
        guardAccent: C("#e6f4ff"),
        bladeDark: C("#222b3d"),
        bladeMid: C("#4a5f82"),
        bladeEdge: C("#cff6ff"),
        fullerColor: C("#8ce8ff"),
        halfWidth: 4.4,
      });
      cv.drawLine(28, 36, 46, 18, C("#aef4ff"), 1.6);
      cv.drawCircleRing(20, 44, 3.2, 1.5, C("#cfe6ff"));
    }
  );

  // (30) 長牙
  out["nagakiba.png"] = renderIcon64(
    (bg) => bg.drawGlow(34, 30, 22, [215, 225, 240, 80]),
    (cv) => {
      drawSwordBlade64(cv, {
        handleMain: C("#211f24"),
        handleTrim: C("#a8242e"),
        guardMain: C("#707885"),
        guardAccent: C("#d8e0eb"),
        bladeDark: C("#444c59"),
        bladeMid: C("#9aa4b3"),
        bladeEdge: C("#ffffff"),
        fullerColor: C("#dce4f0"),
        halfWidth: 1.7,
        curved: 3.8,
        endBlade: 1.06,
      });
    }
  );

  // (31) ヴァイクの戦槍
  out["vykes_war_spear.png"] = renderIcon64(
    (bg) => bg.drawGlow(44, 20, 22, [255, 145, 25, 125]),
    (cv) => {
      cv.drawLine(8, 56, 38, 26, C("#2b2320"), 4);
      cv.drawLine(32, 24, 42, 34, C("#754822"), 3.5);
      cv.drawLine(38, 26, 56, 8, C("#ff941a"), 4.2);
      cv.drawLine(39, 25, 55, 9, C("#fff0a8"), 1.6);
      cv.drawLine(36, 20, 48, 10, C("#ff5511"), 2.2);
      cv.fillCircle(44, 20, 3.0, C("#ffe366"));
    }
  );

  // (32) 巨人の赤髪
  out["giants_red_braid.png"] = renderIcon64(
    (bg) => bg.drawGlow(36, 26, 24, [245, 65, 25, 115]),
    (cv) => {
      cv.drawLine(9, 55, 20, 44, C("#c99d3b"), 4.2);
      cv.fillCircle(21, 43, 3.2, C("#ffe384"));
      // 編まれた炎の紅鞭ループ
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const a = t * Math.PI * 2.1 - 0.5;
        const rx = 35 + Math.cos(a) * 14 * (1 - t * 0.25);
        const ry = 27 + Math.sin(a) * 15 * (1 - t * 0.25);
        cv.fillCircle(rx, ry, 2.7 - t * 0.9, i % 3 === 0 ? C("#ff7733") : C("#c91c22"));
      }
      cv.fillCircle(48, 16, 2.5, C("#ffdf6d"));
    }
  );

  // (33) カーリアの王笏
  out["carian_regal_scepter.png"] = renderIcon64(
    (bg) => bg.drawGlow(46, 18, 22, [85, 215, 255, 135]),
    (cv) => {
      cv.drawLine(8, 56, 40, 24, C("#1b2b52"), 4.2);
      cv.drawLine(9, 55, 39, 25, C("#d9b44a"), 1.6);
      cv.drawCircleRing(46, 18, 9.5, 2.8, C("#e0b84f"));
      cv.fillCircle(46, 18, 6.2, C("#24a8e0"));
      cv.fillCircle(45, 17, 3.8, C("#a8f6ff"));
      cv.fillCircle(44, 16, 1.6, C("#ffffff"));
      cv.drawLine(46, 6, 46, 10, C("#fff0a8"), 2.5);
    }
  );

  // ==========================================
  // 2. コアアイテムアイコン 5種 (64x64)
  // ==========================================
  out["flask_crimson.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 34, 24, [235, 65, 55, 100]),
    (cv) => {
      cv.fillGradientRect(25, 8, 14, 7, C("#ffe384"), C("#b88224"));
      cv.fillGradientRect(27, 15, 10, 8, C("#e8c86a"), C("#9c7426"));
      cv.fillCircle(32, 38, 16.5, C("#9c7426"));
      cv.fillCircle(32, 38, 14, C("#c7222a"));
      cv.fillCircle(30, 35, 9, C("#ff4757"));
      cv.fillCircle(27, 30, 3.5, C("#ffd6d6"));
      cv.drawCircleRing(32, 38, 15.5, 2, C("#f2ca5c"));
    }
  );

  out["grace_guidance.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 28, [255, 215, 75, 135]),
    (cv) => {
      cv.drawCircleRing(32, 32, 19, 3.5, C("#d49b28"));
      cv.drawCircleRing(32, 32, 19, 1.5, C("#fff0a8"));
      cv.drawLine(32, 6, 32, 58, C("#fff4ad"), 3.5);
      cv.drawLine(10, 32, 54, 32, C("#ffd65c"), 3);
      cv.fillCircle(32, 32, 6.5, C("#ffffff"));
    }
  );

  out["golden_seed.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 34, 24, [255, 220, 90, 120]),
    (cv) => {
      for (let y = 11; y <= 52; y++) {
        const t = (y - 11) / 41;
        const halfW = Math.sin(t * Math.PI) * 13 * (0.65 + t * 0.55);
        for (let x = Math.round(32 - halfW); x <= Math.round(32 + halfW); x++) {
          const dist = Math.abs(x - 32) / Math.max(1, halfW);
          const col = dist < 0.25 ? C("#fff7b8") : dist < 0.7 ? C("#f2c244") : C("#b87c19");
          cv.setPixel(x, y, col);
        }
      }
      cv.drawLine(32, 15, 32, 48, C("#fffbe0"), 1.5);
    }
  );

  out["site_of_grace_item.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 26, 24, [255, 210, 65, 130]),
    (cv) => {
      cv.fillGradientRect(18, 45, 28, 10, C("#5c5c66"), C("#2e2e36"));
      cv.fillGradientRect(22, 41, 20, 5, C("#787885"), C("#4a4a52"));
      cv.drawLine(32, 11, 32, 40, C("#fff4b0"), 5);
      cv.drawLine(23, 25, 41, 25, C("#ffd048"), 4);
      cv.fillCircle(32, 25, 4, C("#ffffff"));
    }
  );

  out["elden_remembrance.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 26, [240, 195, 70, 115]),
    (cv) => {
      cv.drawCircleRing(32, 27, 14, 3.5, C("#f7cf60"));
      cv.drawCircleRing(24, 38, 12, 3, C("#eab434"));
      cv.drawCircleRing(40, 38, 12, 3, C("#eab434"));
      cv.drawLine(32, 8, 32, 56, C("#fff5bd"), 3);
      cv.drawLine(18, 49, 46, 49, C("#ffd65c"), 2.5);
      cv.fillCircle(32, 32, 4, C("#ffffff"));
    }
  );

  // ==========================================
  // 3. 防具 24種アイコン (すべて 64x64)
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
      glow: [240, 180, 60, 80],
      plume: "red",
    },
    malenia: {
      main: C("#d9b44a"),
      dark: C("#7a5c1d"),
      trim: C("#fff0a8"),
      accent: C("#9e1c24"),
      glow: [255, 215, 95, 75],
      plume: "wings",
    },
    maliketh_armor: {
      main: C("#1e1b22"),
      dark: C("#0c0a0e"),
      trim: C("#c99d3b"),
      accent: C("#ff2e29"),
      glow: [210, 30, 30, 75],
      plume: "beast",
    },
    snow_witch: {
      main: C("#e6eff8"),
      dark: C("#8ba5c4"),
      trim: C("#b3d8f2"),
      accent: C("#6be0ff"),
      glow: [140, 225, 255, 80],
      isWitchHat: true,
    },
    crucible: {
      main: C("#9e4e2a"),
      dark: C("#542614"),
      trim: C("#d98b48"),
      accent: C("#ffd075"),
      plume: "horns",
    },
    blaidd: {
      main: C("#3f4859"),
      dark: C("#1f242e"),
      trim: C("#b8c8e0"),
      accent: C("#7ce8ff"),
      glow: [110, 215, 255, 80],
      plume: "wolf",
    },
    tree_sentinel_armor: {
      main: C("#e0b548"),
      dark: C("#7d5a16"),
      trim: C("#fff0a8"),
      accent: C("#ffffff"),
      glow: [255, 220, 95, 90],
      plume: "gold_crest",
    },
    white_mask: {
      main: C("#6e141f"),
      dark: C("#2b080d"),
      trim: C("#d9c8b4"),
      accent: C("#ff364a"),
      glow: [215, 25, 45, 80],
      isWhiteMask: true,
    },
    black_knife_armor: {
      main: C("#3b414d"),
      dark: C("#171920"),
      trim: C("#9db8d4"),
      accent: C("#75e3ff"),
      glow: [110, 200, 255, 70],
      isHood: true,
    },
    bull_goat: {
      main: C("#6e6559"),
      dark: C("#36312b"),
      trim: C("#c79b52"),
      accent: C("#ffe094"),
      glow: [195, 160, 95, 75],
      plume: "bull_horns",
    },
  };

  for (const [setId, palette] of Object.entries(armorPalettes)) {
    for (const slotKind of ["helmet", "chestplate", "leggings", "boots"]) {
      out[`${setId}_${slotKind}.png`] = drawArmorIcon64(slotKind, palette);
    }
  }

  // ==========================================
  // 3.5 v4.0 新規アイテムアイコン (ルーン4種 / 鍛石 / 道具3種 / タリスマン10種 / 祈祷書6種 / 遺灰3種)
  // ==========================================
  // 消費ルーン 4種
  const drawRuneIcon = (coreColor, ringColor, glowColor, tier) =>
    renderIcon64(
      (bg) => bg.drawGlow(32, 32, 26, glowColor),
      (cv) => {
        cv.drawCircleRing(32, 32, 18, 3.2, ringColor);
        if (tier >= 2) cv.drawCircleRing(32, 32, 12, 2.0, coreColor);
        if (tier >= 3) {
          cv.drawCircleRing(24, 38, 10, 2.0, ringColor);
          cv.drawCircleRing(40, 38, 10, 2.0, ringColor);
        }
        cv.drawLine(32, 10, 32, 54, coreColor, 3);
        cv.drawLine(18, 32, 46, 32, ringColor, 2.2);
        cv.fillCircle(32, 32, tier >= 4 ? 6.5 : 4.5, C("#ffffff"));
      }
    );

  out["golden_rune_1.png"] = drawRuneIcon(C("#ffe88a"), C("#d9a234"), [255, 205, 70, 100], 1);
  out["golden_rune_5.png"] = drawRuneIcon(C("#fff4b0"), C("#f0bc42"), [255, 220, 85, 120], 2);
  out["hero_rune.png"] = drawRuneIcon(C("#fff9cc"), C("#f5cf58"), [255, 230, 110, 140], 3);
  out["lord_rune.png"] = drawRuneIcon(C("#ffffff"), C("#ffdf6d"), [255, 240, 140, 165], 4);

  // 鍛石
  out["smithing_stone.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 22, [195, 180, 140, 80]),
    (cv) => {
      for (let y = 14; y <= 50; y++) {
        const t = (y - 14) / 36;
        const w = 10 + Math.sin(t * Math.PI) * 9;
        cv.fillGradientRect(Math.round(32 - w), y, Math.round(w * 2), 1, C("#8c8378"), C("#47423c"));
      }
      cv.drawLine(26, 20, 38, 44, C("#d9b44a"), 2.5);
      cv.drawLine(38, 22, 26, 42, C("#ffe894"), 1.8);
      cv.fillCircle(32, 32, 3.2, C("#fff5bd"));
    }
  );

  // 霊馬の指笛
  out["torrent_whistle.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 24, [130, 225, 255, 110]),
    (cv) => {
      cv.drawCircleRing(32, 34, 15, 4.5, C("#d9a941"));
      cv.drawCircleRing(32, 34, 15, 2.0, C("#fff0a8"));
      cv.drawLine(32, 19, 32, 10, C("#fff4b3"), 3);
      cv.fillCircle(32, 34, 5, C("#8ceeff"));
    }
  );

  // 霊呼びの鈴
  out["spirit_bell.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 32, 25, [120, 225, 255, 130]),
    (cv) => {
      cv.fillCircle(32, 15, 4.5, C("#d9b44a"));
      for (let y = 18; y <= 44; y++) {
        const t = (y - 18) / 26;
        const hw = 7 + t * 12;
        cv.fillGradientRect(Math.round(32 - hw), y, Math.round(hw * 2), 1, C("#a8c4e0"), C("#4a6482"));
      }
      cv.drawLine(18, 44, 46, 44, C("#e8c86a"), 3);
      cv.fillCircle(32, 48, 4, C("#9ef7ff"));
      cv.drawLine(28, 26, 36, 36, C("#ffffff"), 1.5);
    }
  );

  // タリスマンポーチ
  out["talisman_pouch.png"] = renderIcon64(
    (bg) => bg.drawGlow(32, 34, 22, [225, 180, 75, 95]),
    (cv) => {
      cv.fillGradientRect(24, 14, 16, 8, C("#8c5e35"), C("#5c3a1e"));
      cv.drawLine(22, 22, 42, 22, C("#f0c654"), 3);
      for (let y = 23; y <= 50; y++) {
        const t = (y - 23) / 27;
        const hw = 10 + Math.sin(t * Math.PI) * 8;
        cv.fillGradientRect(Math.round(32 - hw), y, Math.round(hw * 2), 1, C("#8a5730"), C("#4d2c15"));
      }
      cv.drawCircleRing(32, 37, 6, 2, C("#f2ca5c"));
    }
  );

  // タリスマン 10種
  const drawTalismanIcon = (glow, primary, secondary, shapeFn) =>
    renderIcon64(
      (bg) => bg.drawGlow(32, 32, 25, glow),
      (cv) => {
        cv.drawCircleRing(32, 32, 20, 3.0, secondary);
        shapeFn(cv, primary, secondary);
      }
    );

  out["talisman_shard_of_alexander.png"] = drawTalismanIcon(
    [225, 125, 70, 105], C("#b8663a"), C("#f2c244"),
    (cv, p, s) => {
      cv.fillGradientRect(19, 19, 26, 24, p, C("#6e361c"));
      cv.drawLine(19, 25, 44, 25, s, 3);
      cv.drawLine(25, 28, 39, 39, C("#ff5533"), 2);
    }
  );
  out["talisman_erdtree_favor.png"] = drawTalismanIcon(
    [255, 220, 85, 125], C("#ffd866"), C("#d99e26"),
    (cv, p, s) => {
      cv.fillCircle(32, 32, 13, s);
      cv.drawLine(32, 18, 32, 46, p, 3.5);
      cv.drawLine(22, 28, 32, 34, p, 2.5);
      cv.drawLine(42, 28, 32, 34, p, 2.5);
      cv.fillCircle(32, 23, 4, C("#ffffff"));
    }
  );
  out["talisman_radagon_soreseal.png"] = drawTalismanIcon(
    [255, 90, 60, 125], C("#ff5533"), C("#c99d3b"),
    (cv, p, s) => {
      cv.fillCircle(32, 32, 14, C("#4a1c17"));
      cv.drawLine(22, 22, 42, 42, p, 2.5);
      cv.drawLine(42, 22, 22, 42, p, 2.5);
      cv.drawLine(32, 16, 32, 48, s, 2.5);
      cv.fillCircle(32, 32, 4.5, C("#ffe384"));
    }
  );
  out["talisman_lord_of_blood.png"] = drawTalismanIcon(
    [225, 25, 45, 125], C("#d91e36"), C("#d9a941"),
    (cv, p, s) => {
      cv.fillCircle(32, 32, 13, C("#590b15"));
      cv.drawCircleRing(32, 32, 10, 2.5, s);
      cv.fillCircle(32, 32, 6, p);
      cv.fillCircle(32, 31, 2.5, C("#ff8a96"));
    }
  );
  out["talisman_crimson_assassin.png"] = drawTalismanIcon(
    [235, 45, 55, 115], C("#d92638"), C("#c99d3b"),
    (cv, p, s) => {
      cv.drawLine(20, 44, 46, 18, p, 4.5);
      cv.drawLine(22, 42, 45, 19, C("#ff99a8"), 1.5);
      cv.drawLine(22, 34, 30, 42, s, 3);
    }
  );
  out["talisman_dagger.png"] = drawTalismanIcon(
    [200, 215, 235, 100], C("#dce4f0"), C("#b59852"),
    (cv, p, s) => {
      cv.drawLine(18, 46, 46, 18, p, 3.5);
      cv.drawLine(21, 35, 29, 43, s, 3);
      cv.fillCircle(45, 19, 2.5, C("#ffffff"));
    }
  );
  out["talisman_gold_scarab.png"] = drawTalismanIcon(
    [255, 215, 75, 130], C("#f2c244"), C("#b87c19"),
    (cv, p, s) => {
      cv.fillCircle(32, 34, 11, p);
      cv.fillCircle(32, 22, 6, s);
      cv.drawLine(18, 30, 46, 30, C("#fff7bf"), 2);
      cv.drawLine(32, 23, 32, 45, s, 2);
    }
  );
  out["talisman_dragoncrest.png"] = drawTalismanIcon(
    [185, 200, 225, 110], C("#8c96a6"), C("#e0b84f"),
    (cv, p, s) => {
      cv.fillGradientRect(21, 18, 22, 26, p, C("#464d59"));
      cv.drawLine(32, 18, 32, 44, s, 2.5);
      cv.drawLine(22, 28, 42, 28, s, 2.5);
      cv.fillCircle(32, 28, 3.5, C("#fff4b3"));
    }
  );
  out["talisman_rotten_winged.png"] = drawTalismanIcon(
    [245, 90, 55, 120], C("#e04838"), C("#f0c654"),
    (cv, p, s) => {
      cv.drawLine(32, 16, 32, 48, s, 3);
      cv.drawLine(32, 28, 16, 20, p, 4);
      cv.drawLine(32, 28, 48, 20, p, 4);
      cv.drawLine(32, 34, 18, 38, p, 3);
      cv.drawLine(32, 34, 46, 38, p, 3);
    }
  );
  out["talisman_godfrey_icon.png"] = drawTalismanIcon(
    [255, 210, 95, 115], C("#e8c35f"), C("#9c7022"),
    (cv, p, s) => {
      cv.fillCircle(32, 32, 13, s);
      cv.fillCircle(32, 32, 8, p);
      cv.drawLine(24, 22, 40, 22, C("#ffffff"), 2.5);
      cv.fillRect(27, 29, 3, 2, C("#2b1e10"));
      cv.fillRect(34, 29, 3, 2, C("#2b1e10"));
    }
  );

  // 祈祷書 6種
  const drawScrollIcon = (glow, ribbon, sigil) =>
    renderIcon64(
      (bg) => bg.drawGlow(32, 32, 24, glow),
      (cv) => {
        cv.fillGradientRect(18, 13, 28, 38, C("#e8dcc0"), C("#b8a47c"));
        cv.fillRect(15, 12, 34, 5, C("#8c6230"));
        cv.fillRect(15, 47, 34, 5, C("#8c6230"));
        cv.fillRect(18, 29, 28, 5, ribbon);
        cv.drawCircleRing(32, 31, 8, 2, sigil);
        cv.fillCircle(32, 31, 3, sigil);
      }
    );

  out["scroll_black_flame.png"] = drawScrollIcon([220, 230, 245, 110], C("#1b1920"), C("#ffffff"));
  out["scroll_rot_breath.png"] = drawScrollIcon([235, 65, 55, 115], C("#8c1b22"), C("#ff5533"));
  out["scroll_dragon_lightning.png"] = drawScrollIcon([255, 55, 45, 125], C("#7a1414"), C("#ff3b30"));
  out["scroll_frenzied_burst.png"] = drawScrollIcon([255, 165, 25, 130], C("#a85212"), C("#ffe366"));
  out["scroll_discus_of_light.png"] = drawScrollIcon([255, 225, 85, 125], C("#b8821c"), C("#fff7bf"));
  out["scroll_burn_o_flame.png"] = drawScrollIcon([255, 95, 25, 130], C("#9c2810"), C("#ff7722"));

  // 遺灰 3種
  const drawAshIcon = (glow, core, accent) =>
    renderIcon64(
      (bg) => bg.drawGlow(32, 32, 24, glow),
      (cv) => {
        cv.fillCircle(32, 38, 13, C("#5c6775"));
        cv.fillCircle(32, 38, 9.5, core);
        cv.fillCircle(28, 30, 6, accent);
        cv.fillCircle(36, 28, 5, accent);
        cv.fillCircle(32, 22, 4, C("#e6fbff"));
        cv.drawCircleRing(32, 38, 13, 2, C("#b8e6ff"));
      }
    );

  out["ash_wolves.png"] = drawAshIcon([110, 220, 255, 120], C("#94d8f2"), C("#c8f2ff"));
  out["ash_mimic.png"] = drawAshIcon([175, 225, 255, 130], C("#cfd9e6"), C("#ffffff"));
  out["ash_tiche.png"] = drawAshIcon([225, 65, 95, 125], C("#474d5e"), C("#ff4757"));

  return out;
}

// ==========================================
// 4. 3D 武器テクスチャ (全24種: 128x128 per-face UV 専用レイアウト)
//    [0..31,  0..63]:  Blade Front (north)
//    [32..47, 0..63]:  Blade Back  (south)
//    [48..55, 0..63]:  Blade Edge  (east)
//    [56..63, 0..63]:  Blade Spine (west / up / down)
//    [64..95, 0..31]:  Guard Front (north)
//    [96..127,0..31]:  Guard Back  (south)
//    [64..95, 32..63]: Guard Sides (east / west)
//    [96..127,32..63]: Guard Cap   (up / down)
//    [0..63,  64..127]:Hilt / Grip / Shaft
//    [64..95, 64..95]: Special Primary (runes, tentacles, frost, night gem)
//    [96..127,64..95]: Special Secondary (flame gem, gold helix, red lightning)
//    [64..127,96..127]:Glow / Tip / Ornament
// ==========================================
export function generateWeapon3DTextures() {
  const out = {};

  const createSheet = (base, edge, guard, handle, accent, customFn) => {
    const cv = new Canvas(128, 128);
    // Blade Front (north): 0..31, 0..63
    cv.fillGradientRect(0, 0, 32, 64, base, mixColor(base, edge, 0.4));
    cv.drawLine(15, 0, 15, 63, mixColor(base, C("#000000"), 0.35), 2);
    cv.drawLine(16, 0, 16, 63, accent, 1);
    // Blade Back (south): 32..47, 0..63
    cv.fillGradientRect(32, 0, 16, 64, mixColor(base, C("#000000"), 0.15), base);
    cv.drawLine(39, 0, 39, 63, accent, 1);
    // Blade Cutting Edge (east): 48..55, 0..63
    cv.fillGradientRect(48, 0, 8, 64, edge, C("#ffffff"));
    // Blade Spine (west/up/down): 56..63, 0..63
    cv.fillGradientRect(56, 0, 8, 64, mixColor(base, C("#000000"), 0.45), base);

    // Guard Front/Back/Sides/Caps: 64..127, 0..63
    cv.fillGradientRect(64, 0, 32, 32, guard, mixColor(guard, accent, 0.4));
    cv.drawCircleRing(80, 16, 9, 2, accent);
    cv.fillGradientRect(96, 0, 32, 32, mixColor(guard, C("#000000"), 0.2), guard);
    cv.drawCircleRing(112, 16, 7, 1.5, accent);
    cv.fillGradientRect(64, 32, 32, 32, guard, mixColor(guard, C("#000000"), 0.25));
    cv.fillGradientRect(96, 32, 32, 32, mixColor(guard, accent, 0.3), guard);

    // Hilt / Shaft: 0..63, 64..127
    cv.fillGradientRect(0, 64, 64, 64, handle, mixColor(handle, guard, 0.25));
    for (let y = 66; y < 126; y += 7) {
      cv.drawLine(0, y, 63, y + 4, guard, 2);
      cv.drawLine(0, y + 4, 63, y, mixColor(handle, C("#000000"), 0.45), 1);
    }

    // Special Zones: 64..127, 64..127
    cv.fillGradientRect(64, 64, 32, 32, edge, accent);
    cv.fillGradientRect(96, 64, 32, 32, accent, edge);
    cv.fillGradientRect(64, 96, 64, 32, edge, accent);
    cv.drawGlow(96, 96, 26, [accent[0], accent[1], accent[2], 145]);

    if (customFn) customFn(cv);
    cv.addNoise(42, 7);
    return cv.toPngBuffer();
  };

  // 1. 名刀月隠
  out["moonveil_3d.png"] = createSheet(
    C("#213863"), C("#8ceeff"), C("#d7b55a"), C("#1a1d2e"), C("#d8fbff"),
    (cv) => {
      for (let y = 4; y < 60; y += 6) {
        cv.drawLine(2, y, 28, y + 3, C("#7ee8ff"), 1);
        cv.drawLine(33, y, 46, y + 2, C("#7ee8ff"), 1);
      }
      cv.drawGlow(80, 80, 14, [110, 235, 255, 210]);
    }
  );
  // 2. 屍山血河
  out["rivers_of_blood_3d.png"] = createSheet(
    C("#4f0812"), C("#ff364a"), C("#8c2029"), C("#240d12"), C("#ff7b8a"),
    (cv) => {
      for (let y = 6; y < 58; y += 7) {
        cv.drawLine(0, y, 31, y - 4, C("#ff1f38"), 2);
        cv.drawLine(32, y, 47, y + 3, C("#d9142b"), 1.5);
      }
      cv.fillCircle(80, 80, 9, C("#ff2b3f"));
    }
  );
  // 3. 暗月の大剣
  out["dark_moon_greatsword_3d.png"] = createSheet(
    C("#3b8db5"), C("#d9fbff"), C("#8ab7d9"), C("#1b2a3b"), C("#ffffff"),
    (cv) => {
      for (let y = 8; y < 56; y += 10) {
        cv.drawLine(4, y, 26, y + 6, C("#ffffff"), 1.5);
        cv.drawLine(26, y + 6, 4, y + 12, C("#aef2ff"), 1.5);
        cv.drawLine(34, y, 45, y + 5, C("#d9fbff"), 1);
      }
    }
  );
  // 4. 星砕きの大剣（表裏重力紋章＆ギザ刃）
  out["starscourge_greatsword_3d.png"] = createSheet(
    C("#2f2938"), C("#79658c"), C("#c89d47"), C("#241b17"), C("#c57aff"),
    (cv) => {
      cv.drawCircleRing(16, 30, 10, 2, C("#d99eff"));
      cv.drawLine(6, 30, 26, 30, C("#e8c2ff"), 2);
      cv.drawLine(16, 20, 16, 40, C("#e8c2ff"), 2);
      cv.drawCircleRing(40, 30, 5, 1.5, C("#d99eff"));
      cv.drawGlow(80, 80, 16, [180, 90, 255, 200]);
    }
  );
  // 5. マレニアの義手刀
  out["hand_of_malenia_3d.png"] = createSheet(
    C("#ba8e30"), C("#fff3b0"), C("#e8c35f"), C("#6e4d23"), C("#ffffff"),
    (cv) => {
      cv.drawLine(2, 14, 30, 14, C("#fff9d6"), 2);
      cv.drawCircleRing(80, 16, 9, 2, C("#a83b28"));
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
        cv.fillCircle(8 + (i % 2) * 14, 10 + i * 9, 2.5, C("#ff5e3a"));
      }
    }
  );
  // 8. 断胴の大鉈
  out["executioners_greataxe_3d.png"] = createSheet(
    C("#404652"), C("#d4dde8"), C("#7a1b22"), C("#422d20"), C("#eef4fa"),
    (cv) => {
      cv.fillCircle(16, 38, 7, C("#8f141d"));
      cv.fillCircle(40, 38, 4, C("#8f141d"));
      cv.drawLine(0, 52, 55, 52, C("#f0f5fa"), 2);
    }
  );
  // 9. 冒涜の聖剣（黄金聖剣＋赤い触手）
  out["blasphemous_blade_3d.png"] = createSheet(
    C("#9c7028"), C("#ffd770"), C("#d9a941"), C("#3d1c15"), C("#ff3b28"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#8c0f18"), C("#ff3b2e"));
      for (let y = 68; y < 124; y += 7) {
        cv.drawLine(64, y, 127, y + 4, C("#ff7755"), 2);
      }
      cv.drawLine(4, 10, 26, 48, C("#d91e2a"), 3);
      cv.drawLine(34, 12, 45, 45, C("#d91e2a"), 2);
    }
  );
  // 10. 神の遺剣（黄金二重螺旋）
  out["sacred_relic_sword_3d.png"] = createSheet(
    C("#e6b63c"), C("#fff9c7"), C("#fff0a8"), C("#8f6b22"), C("#ffffff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#ffd866"), C("#ffffff"));
      for (let i = 0; i < 64; i += 8) {
        cv.drawLine(0, i, 31, i + 6, C("#ffffff"), 2);
        cv.drawLine(32, i + 6, 47, i, C("#fff0a8"), 1.5);
      }
    }
  );
  // 11. マリケスの黒き剣（表裏・運命の死ルーン）
  out["malikeths_black_blade_3d.png"] = createSheet(
    C("#18141c"), C("#332938"), C("#c99d3b"), C("#120e14"), C("#ff2e26"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#6e090f"), C("#ff3629"));
      for (let y = 8; y < 56; y += 11) {
        cv.drawLine(4, y, 27, y + 6, C("#ff2b24"), 2);
        cv.drawLine(27, y, 4, y + 6, C("#ff6644"), 1);
        cv.drawLine(34, y, 45, y + 5, C("#ff2b24"), 1.5);
      }
    }
  );
  // 12. モーグウィンの聖槍
  out["mohgwyns_sacred_spear_3d.png"] = createSheet(
    C("#6e0b16"), C("#e82339"), C("#cfa144"), C("#2e1618"), C("#ff5e6c"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#b51224"), C("#ff4757"));
      cv.drawCircleRing(80, 16, 10, 2.5, C("#ff2e43"));
    }
  );
  // 13. グランサクスの雷
  out["bolt_of_gransax_3d.png"] = createSheet(
    C("#8f6232"), C("#e3ad54"), C("#c99742"), C("#4d331b"), C("#ff3329"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#9c1118"), C("#ff4733"));
      cv.drawLine(68, 70, 120, 120, C("#ffd1b8"), 3);
      cv.drawLine(120, 70, 68, 120, C("#ff2e24"), 2);
    }
  );
  // 14. 夜と炎の剣（青・赤の独立面表現）
  out["sword_of_night_and_flame_3d.png"] = createSheet(
    C("#707d91"), C("#e3ebf5"), C("#d9b048"), C("#1e1a26"), C("#fff0a8"),
    (cv) => {
      cv.fillGradientRect(64, 64, 32, 32, C("#104ea8"), C("#4de1ff"));
      cv.fillGradientRect(96, 64, 32, 32, C("#a81810"), C("#ff7733"));
      cv.drawLine(6, 0, 6, 63, C("#33ccff"), 2);
      cv.drawLine(25, 0, 25, 63, C("#ff5522"), 2);
      cv.drawLine(36, 0, 36, 63, C("#33ccff"), 1.5);
      cv.drawLine(43, 0, 43, 63, C("#ff5522"), 1.5);
    }
  );
  // 15. エレオノーラの双薙刀
  out["eleonoras_poleblade_3d.png"] = createSheet(
    C("#5c0916"), C("#e0243d"), C("#cf9f42"), C("#2e1e19"), C("#ff6b7a"),
    (cv) => {
      cv.drawLine(0, 20, 31, 24, C("#ff2942"), 2);
      cv.drawLine(0, 44, 31, 40, C("#ff2942"), 2);
    }
  );
  // 16. 猟犬の長牙
  out["bloodhounds_fang_3d.png"] = createSheet(
    C("#444a54"), C("#cdd6e0"), C("#6e6966"), C("#241f1c"), C("#c41e2e"),
    (cv) => {
      for (let y = 10; y < 56; y += 11) {
        cv.drawLine(2, y, 28, y + 3, C("#9e1925"), 1.5);
      }
    }
  );

  // === v3.0 新規 8 武器 (128x128 3Dテクスチャ) ===
  // 17. 黄金のハルバード
  out["golden_halberd_3d.png"] = createSheet(
    C("#b88a2e"), C("#fff2b2"), C("#f0c654"), C("#6e4d18"), C("#ffffff"),
    (cv) => {
      cv.drawCircleRing(16, 28, 9, 2, C("#fff7bf"));
      cv.drawLine(16, 10, 16, 54, C("#fff0a8"), 2);
      cv.drawGlow(96, 96, 22, [255, 225, 110, 175]);
    }
  );
  // 18. ゴッドフレイの王斧
  out["axe_of_godfrey_3d.png"] = createSheet(
    C("#8f6728"), C("#f2d072"), C("#c99d3b"), C("#4d3217"), C("#fff0b3"),
    (cv) => {
      // 獅子王の紋章刻み＆刃こぼれ表現
      cv.drawCircleRing(16, 32, 10, 2, C("#ffe894"));
      cv.fillRect(2, 12, 6, 8, C("#2b1e14"));
      cv.drawLine(48, 0, 48, 63, C("#fff5cc"), 2);
    }
  );
  // 19. 竜王の岩剣
  out["dragon_kings_cragblade_3d.png"] = createSheet(
    C("#474145"), C("#a39792"), C("#706058"), C("#2e211e"), C("#ff3b30"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#8c1118"), C("#ff4733"));
      for (let y = 6; y < 60; y += 9) {
        cv.drawLine(2, y, 28, y + 5, C("#ff3b30"), 2);
        cv.drawLine(34, y, 46, y + 4, C("#ff5e4d"), 1.5);
      }
    }
  );
  // 20. グレートソード
  out["greatsword_3d.png"] = createSheet(
    C("#2c313b"), C("#cbd4e0"), C("#4e5461"), C("#241c17"), C("#eef4fc"),
    (cv) => {
      cv.drawLine(15, 0, 15, 63, C("#8e98a8"), 3);
      cv.drawLine(39, 0, 39, 63, C("#77808f"), 2);
    }
  );
  // 21. 慈悲の短剣
  out["misericorde_3d.png"] = createSheet(
    C("#7a8291"), C("#ffffff"), C("#e0b84f"), C("#2e2018"), C("#fff4bd"),
    (cv) => {
      cv.drawLine(15, 0, 15, 63, C("#ffffff"), 2);
      cv.drawCircleRing(80, 16, 7, 1.5, C("#fff5c0"));
    }
  );
  // 22. 死かき棒
  out["deaths_poker_3d.png"] = createSheet(
    C("#2d313b"), C("#8ec7e6"), C("#3d424f"), C("#1c1e24"), C("#b8eeff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#3d8bb8"), C("#e3faff"));
      cv.drawGlow(96, 96, 24, [130, 225, 255, 210]);
    }
  );
  // 23. 翼の鎌
  out["winged_scythe_3d.png"] = createSheet(
    C("#8f9aa8"), C("#ffffff"), C("#d9b44a"), C("#5c441c"), C("#fff4bd"),
    (cv) => {
      // Zone D 左側を白い天使の羽根に
      cv.fillGradientRect(64, 64, 32, 64, C("#dce4f2"), C("#ffffff"));
      for (let y = 68; y < 124; y += 6) {
        cv.drawLine(64, y, 95, y + 3, C("#aebbd1"), 1);
      }
    }
  );
  // 24. 遺跡の大剣
  out["ruins_greatsword_3d.png"] = createSheet(
    C("#403c47"), C("#8d8599"), C("#c99d3b"), C("#2e2119"), C("#c882ff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#4b1c7a"), C("#d49eff"));
      cv.drawLine(4, 10, 26, 48, C("#c882ff"), 2);
      cv.drawLine(24, 16, 8, 52, C("#e0b8ff"), 1.5);
      cv.drawCircleRing(16, 32, 8, 1.5, C("#d9a8ff"));
    }
  );

  // === v4.0 新規 9 武器 (128x128 3Dテクスチャ) ===
  // 25. 黄金律の聖印
  out["golden_order_seal_3d.png"] = createSheet(
    C("#e6b63c"), C("#fff8bd"), C("#f2c84b"), C("#8c621b"), C("#ffffff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#d99e26"), C("#fffbe0"));
      cv.drawCircleRing(80, 80, 11, 2, C("#ffffff"));
      cv.drawGlow(96, 96, 22, [255, 230, 120, 210]);
    }
  );
  // 26. 巨人の砕き
  out["giant_crusher_3d.png"] = createSheet(
    C("#4d525c"), C("#b8c2cf"), C("#6e7682"), C("#362921"), C("#dce4f0"),
    (cv) => {
      for (let y = 8; y < 56; y += 12) cv.drawLine(0, y, 47, y + 3, C("#2a2d33"), 2);
      cv.drawLine(15, 0, 15, 63, C("#9ea8b8"), 3);
    }
  );
  // 27. 黒き刃
  out["black_knife_3d.png"] = createSheet(
    C("#1f1b24"), C("#473d4f"), C("#c99d3b"), C("#17141a"), C("#ff3629"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#6e090f"), C("#ff3629"));
      cv.drawLine(0, 10, 31, 50, C("#ff2e24"), 2);
      cv.drawLine(32, 14, 47, 46, C("#ff5533"), 1.5);
    }
  );
  // 28. マリカの槌
  out["marikas_hammer_3d.png"] = createSheet(
    C("#332e2b"), C("#736a63"), C("#c99d3b"), C("#2e241e"), C("#ffe373"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#d9a426"), C("#fffbe0"));
      cv.drawLine(4, 12, 28, 48, C("#ffe373"), 2.5);
      cv.drawLine(26, 14, 6, 46, C("#fff7bf"), 2);
      cv.drawGlow(96, 96, 20, [255, 225, 110, 195]);
    }
  );
  // 29. 王家のグレートソード
  out["royal_greatsword_3d.png"] = createSheet(
    C("#28334a"), C("#94d4ff"), C("#9db5d4"), C("#1d2330"), C("#e0fbff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#2478b5"), C("#ccf8ff"));
      for (let y = 8; y < 56; y += 10) {
        cv.drawLine(4, y, 27, y + 6, C("#aef4ff"), 1.5);
      }
      cv.drawGlow(80, 80, 16, [120, 230, 255, 200]);
    }
  );
  // 30. 長牙
  out["nagakiba_3d.png"] = createSheet(
    C("#596270"), C("#ffffff"), C("#828c99"), C("#241b1c"), C("#d92434"),
    (cv) => {
      cv.drawLine(0, 65, 63, 125, C("#a81c28"), 2);
      cv.drawLine(16, 0, 16, 63, C("#eef4fc"), 2);
    }
  );
  // 31. ヴァイクの戦槍
  out["vykes_war_spear_3d.png"] = createSheet(
    C("#362a24"), C("#ff941a"), C("#6e4d28"), C("#241a15"), C("#ffe366"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#b83b0e"), C("#ffe366"));
      for (let y = 6; y < 58; y += 9) {
        cv.drawLine(2, y, 28, y + 4, C("#ff7711"), 2);
      }
      cv.drawGlow(96, 96, 22, [255, 165, 30, 210]);
    }
  );
  // 32. 巨人の赤髪
  out["giants_red_braid_3d.png"] = createSheet(
    C("#b81b22"), C("#ff6b33"), C("#d9a941"), C("#6e4d18"), C("#ffdf6d"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#9c141a"), C("#ff6622"));
      for (let y = 4; y < 60; y += 6) {
        cv.drawLine(0, y, 31, y + 4, C("#ff4726"), 2);
      }
    }
  );
  // 33. カーリアの王笏
  out["carian_regal_scepter_3d.png"] = createSheet(
    C("#1b2b52"), C("#8ceeff"), C("#e0b84f"), C("#162345"), C("#ffffff"),
    (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#1888cc"), C("#c8fbff"));
      cv.drawGlow(96, 96, 24, [90, 235, 255, 225]);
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
    blaidd: {
      plate: C("#3b4454"),
      dark: C("#1b2029"),
      trim: C("#b8c8e0"),
      cloth: C("#272c36"),
      accent: C("#7ce8ff"),
      eye: C("#ffbe44"),
      plume: C("#4a5363"),
    },
    tree_sentinel_armor: {
      plate: C("#d9ad44"),
      dark: C("#7a5917"),
      trim: C("#fff0a8"),
      cloth: C("#751b22"),
      accent: C("#fffbe0"),
      eye: C("#ffe373"),
      plume: C("#eef4fc"),
    },
    white_mask: {
      plate: C("#5c121b"),
      dark: C("#1f060a"),
      trim: C("#d9c8b4"),
      cloth: C("#26080d"),
      accent: C("#ff364a"),
      eye: C("#ff364a"),
      plume: C("#e6ecf5"),
      isWhiteMask: true,
    },
    black_knife_armor: {
      plate: C("#363c47"),
      dark: C("#14171d"),
      trim: C("#9db8d4"),
      cloth: C("#1b1f29"),
      accent: C("#75e3ff"),
      eye: C("#75e3ff"),
      plume: C("#80b8db"),
    },
    bull_goat: {
      plate: C("#6b6256"),
      dark: C("#332e28"),
      trim: C("#c79b52"),
      cloth: C("#473f36"),
      accent: C("#ffe094"),
      eye: C("#ffd266"),
      plume: C("#b58942"),
    },
  };

  for (const [setId, p] of Object.entries(sets)) {
    {
      const cv = new Canvas(64, 32);
      cv.fillGradientRect(0, 0, 32, 16, p.plate, p.dark);
      cv.drawLine(0, 10, 31, 10, p.trim, 1);
      cv.fillGradientRect(16, 16, 24, 16, p.plate, p.dark);
      cv.fillRect(21, 20, 6, 10, mixColor(p.plate, p.trim, 0.25));
      cv.drawLine(24, 19, 24, 30, p.trim, 1);
      cv.drawLine(16, 27, 39, 27, p.trim, 1);
      cv.fillRect(32, 20, 8, 12, p.cloth);
      cv.fillGradientRect(40, 16, 16, 16, p.plate, p.dark);
      cv.fillRect(40, 20, 16, 3, p.trim);
      cv.fillGradientRect(0, 16, 16, 16, p.dark, p.plate);
      cv.drawLine(0, 26, 15, 26, p.trim, 1);
      cv.addNoise(311, 7);
      out[`${setId}_layer_1.png`] = cv.toPngBuffer();
    }

    {
      const cv = new Canvas(64, 32);
      cv.fillGradientRect(16, 16, 24, 16, p.cloth, p.dark);
      cv.drawLine(16, 21, 39, 21, p.trim, 2);
      cv.fillGradientRect(0, 16, 16, 16, p.plate, p.dark);
      cv.drawLine(0, 24, 15, 24, p.trim, 1);
      cv.addNoise(312, 7);
      out[`${setId}_layer_2.png`] = cv.toPngBuffer();
    }

    {
      const cv = new Canvas(64, 64);
      cv.fillGradientRect(0, 0, 36, 32, p.plate, p.dark);
      cv.fillRect(9, 13, 9, 2, C("#0d0f14"));
      cv.setPixel(11, 13, p.eye);
      cv.setPixel(15, 13, p.eye);
      cv.drawLine(13, 9, 13, 17, p.trim, 1);
      cv.fillGradientRect(36, 0, 28, 32, p.trim, p.accent);
      cv.fillGradientRect(0, 32, 32, 32, p.plume, mixColor(p.plume, p.dark, 0.25));
      for (let x = 2; x < 30; x += 4) {
        cv.drawLine(x, 32, x, 63, mixColor(p.plume, C("#ffffff"), 0.25), 1);
      }
      cv.fillGradientRect(32, 32, 32, 32, p.cloth, p.trim);
      if (p.isWhiteMask) {
        cv.fillGradientRect(6, 7, 14, 14, C("#f0f4fa"), C("#b8c2d1"));
        cv.fillRect(8, 12, 3, 2, C("#14161c"));
        cv.fillRect(15, 12, 3, 2, C("#14161c"));
        cv.setPixel(9, 12, p.eye);
        cv.setPixel(16, 12, p.eye);
        cv.drawLine(13, 8, 13, 19, C("#8e96a6"), 1);
      }
      cv.addNoise(313, 6);
      out[`${setId}_helmet_3d.png`] = cv.toPngBuffer();
    }
  }

  return out;
}

// ==========================================
// 6. ブロックテクスチャ (祝福 + ボス召喚台座 9種)
// ==========================================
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
    cv.drawGlow(16, 16, 8, [glowColor[0], glowColor[1], glowColor[2], 145]);
    cv.addNoise(202, 12);
    return cv.toPngBuffer();
  };

  out["altar_tree_sentinel.png"] = makeAltar(C("#524833"), C("#2c2518"), C("#f0c654"), C("#fff2b2"));
  out["altar_margit.png"] = makeAltar(C("#3b3a44"), C("#232229"), C("#d4a43b"), C("#ffe178"));
  out["altar_radahn.png"] = makeAltar(C("#402a29"), C("#211417"), C("#a45eff"), C("#f5b849"));
  out["altar_mohg.png"] = makeAltar(C("#2b141a"), C("#14080b"), C("#d91e36"), C("#ff5e6c"));
  out["altar_godfrey.png"] = makeAltar(C("#544b3e"), C("#2b2620"), C("#f2d272"), C("#e8f4ff"));
  out["altar_maliketh.png"] = makeAltar(C("#292226"), C("#141013"), C("#b81d24"), C("#ff3b3f"));
  out["altar_placidusax.png"] = makeAltar(C("#453d38"), C("#211c19"), C("#d99a38"), C("#ff4733"));
  out["altar_malenia.png"] = makeAltar(C("#4f2c26"), C("#261210"), C("#e6543e"), C("#ffd770"));
  out["altar_elden_beast.png"] = makeAltar(C("#18213d"), C("#0c1124"), C("#f0c654"), C("#fff4b3"));

  return out;
}

// ==========================================
// 7. エンティティテクスチャ
//    雑魚9種: 128x128 独立UV
//    ボス9体: 256x256 独立UV
// ==========================================
export function generateEntityTextures() {
  const out = {};

  const makeMinion128 = ({ armor, trim, cloth, skin, eye, plume, weapon, shield, custom }) => {
    const cv = new Canvas(128, 128);
    cv.fillGradientRect(0, 0, 48, 32, armor, mixColor(armor, C("#09090d"), 0.38));
    cv.drawLine(0, 14, 47, 14, trim, 2);
    cv.drawLine(14, 0, 14, 31, trim, 1);
    cv.fillGradientRect(48, 0, 48, 32, skin ?? armor, mixColor(skin ?? armor, C("#050508"), 0.45));
    cv.fillRect(56, 11, 8, 2, C("#08090c"));
    cv.fillRect(57, 11, 2, 2, eye);
    cv.fillRect(61, 11, 2, 2, eye);
    cv.fillGradientRect(96, 0, 32, 32, plume ?? trim, mixColor(plume ?? trim, C("#ffffff"), 0.2));
    cv.fillGradientRect(0, 32, 48, 32, cloth, mixColor(cloth, C("#070709"), 0.4));
    cv.drawLine(0, 56, 47, 56, trim, 1);
    cv.fillGradientRect(48, 32, 48, 32, armor, trim);
    cv.fillGradientRect(96, 32, 32, 32, mixColor(armor, C("#0c0c10"), 0.25), trim);
    cv.fillGradientRect(0, 64, 64, 64, weapon, trim);
    cv.drawLine(0, 96, 63, 96, mixColor(weapon, C("#ffffff"), 0.45), 2);
    cv.fillGradientRect(64, 64, 64, 64, shield ?? weapon, trim);
    cv.drawCircleRing(96, 96, 16, 2, trim);

    if (custom) custom(cv);
    cv.addNoise(55, 7);
    return cv.toPngBuffer();
  };

  out["banished_knight.png"] = makeMinion128({
    armor: C("#707985"), trim: C("#c8b688"), cloth: C("#6e1f26"),
    eye: C("#7df5ff"), plume: C("#ebf2fa"), weapon: C("#cdd7e2"), shield: C("#4a525e"),
  });
  out["omenkiller.png"] = makeMinion128({
    armor: C("#3b2d29"), trim: C("#8c6244"), cloth: C("#261c1a"), skin: C("#6b5952"),
    eye: C("#ff7722"), plume: C("#b8a88a"), weapon: C("#8c96a1"), shield: C("#8f1c24"),
  });
  out["cleanrot_knight.png"] = makeMinion128({
    armor: C("#c7a246"), trim: C("#f2d57e"), cloth: C("#781a24"),
    eye: C("#ff4733"), plume: C("#a81c29"), weapon: C("#e8c358"), shield: C("#b54332"),
  });
  out["crucible_knight.png"] = makeMinion128({
    armor: C("#964a26"), trim: C("#d98b48"), cloth: C("#5c2414"),
    eye: C("#ffaa33"), plume: C("#c46936"), weapon: C("#b86b3a"), shield: C("#78371c"),
    custom: (cv) => {
      cv.drawLine(96, 76, 96, 116, C("#ffd27a"), 2);
      cv.drawLine(82, 92, 110, 92, C("#ffd27a"), 1);
    },
  });
  out["albinauric.png"] = makeMinion128({
    armor: C("#555e66"), trim: C("#8f9ba6"), cloth: C("#3b4a5e"), skin: C("#b8c2c9"),
    eye: C("#f2f7fa"), plume: C("#9ea8b3"), weapon: C("#6b4c32"), shield: C("#555e66"),
    custom: (cv) => {
      cv.fillRect(55, 10, 3, 3, C("#10141a"));
      cv.fillRect(62, 10, 3, 3, C("#10141a"));
      cv.setPixel(56, 11, C("#ffffff"));
      cv.setPixel(63, 11, C("#ffffff"));
    },
  });
  out["godrick_soldier.png"] = makeMinion128({
    armor: C("#4a6646"), trim: C("#d9b348"), cloth: C("#7a1f24"), skin: C("#8f969e"),
    eye: C("#ffd56b"), plume: C("#d9b348"), weapon: C("#b8c2cc"), shield: C("#3d5c3b"),
    custom: (cv) => cv.fillCircle(14, 14, 4, C("#f0c654")),
  });
  out["glintstone_sorcerer.png"] = makeMinion128({
    armor: C("#222b52"), trim: C("#5ec7e6"), cloth: C("#171e3b"), skin: C("#96a3b3"),
    eye: C("#4de8ff"), plume: C("#2cb6e0"), weapon: C("#4d3623"), shield: C("#3de8ff"),
    custom: (cv) => cv.drawGlow(96, 96, 22, [60, 235, 255, 210]),
  });
  out["black_knife_assassin.png"] = makeMinion128({
    armor: C("#2e313b"), trim: C("#8992a6"), cloth: C("#171921"), skin: C("#1c1f29"),
    eye: C("#ff4747"), plume: C("#596070"), weapon: C("#1f161b"), shield: C("#ff2e2b"),
    custom: (cv) => {
      cv.drawLine(0, 72, 63, 118, C("#ff2b24"), 2);
      cv.drawGlow(32, 96, 18, [255, 40, 40, 140]);
    },
  });
  out["living_jar.png"] = makeMinion128({
    armor: C("#8c5e3c"), trim: C("#d9a954"), cloth: C("#6b4428"), skin: C("#9c1f25"),
    eye: C("#ffd56b"), plume: C("#b3242b"), weapon: C("#9c6b46"), shield: C("#8c5e3c"),
    custom: (cv) => {
      cv.fillGradientRect(0, 0, 48, 32, C("#946441"), C("#6e472b"));
      cv.drawLine(0, 8, 47, 8, C("#d9a954"), 2);
      cv.drawLine(0, 24, 47, 24, C("#d9a954"), 2);
      cv.drawCircleRing(20, 16, 5, 1.5, C("#f0c654"));
      cv.fillGradientRect(48, 0, 48, 32, C("#a81e24"), C("#6e1015"));
      cv.drawCircleRing(60, 12, 4, 1, C("#d9a954"));
    },
  });

  // === v4.0 新規雑魚 6種 (128x128) ===
  out["godskin_apostle.png"] = makeMinion128({
    armor: C("#d9c8b4"), trim: C("#8c735b"), cloth: C("#e6d8c3"), skin: C("#4a3a35"),
    eye: C("#ffe066"), plume: C("#e6d8c3"), weapon: C("#b8c2cf"), shield: C("#141418"),
    custom: (cv) => {
      for (let y = 4; y < 28; y += 6) cv.drawLine(2, y, 44, y + 2, C("#6e5344"), 1);
      cv.drawGlow(96, 96, 20, [240, 244, 255, 160]);
    },
  });
  out["nights_cavalry.png"] = makeMinion128({
    armor: C("#171920"), trim: C("#4d5361"), cloth: C("#0d0e12"), skin: C("#222530"),
    eye: C("#ff9e33"), plume: C("#1c1f26"), weapon: C("#6b7382"), shield: C("#1f222b"),
    custom: (cv) => {
      cv.fillGradientRect(64, 64, 64, 64, C("#1b1d24"), C("#0c0d12"));
      cv.drawLine(64, 80, 127, 80, C("#596070"), 2);
    },
  });
  out["troll.png"] = makeMinion128({
    armor: C("#5c524a"), trim: C("#8c7d6e"), cloth: C("#3d322b"), skin: C("#6e6359"),
    eye: C("#ff9922"), plume: C("#7a7066"), weapon: C("#4f545e"), shield: C("#36312d"),
    custom: (cv) => {
      cv.fillRect(10, 6, 24, 18, C("#1c1816")); // 腹部の石板空洞
      cv.drawLine(14, 10, 30, 20, C("#8c7d6e"), 1.5);
    },
  });
  out["sanguine_noble.png"] = makeMinion128({
    armor: C("#7a101b"), trim: C("#d9a941"), cloth: C("#2b080e"), skin: C("#3d2b2e"),
    eye: C("#ff2e43"), plume: C("#c9b89c"), weapon: C("#b51728"), shield: C("#8c1220"),
    custom: (cv) => {
      cv.drawLine(0, 74, 63, 114, C("#ff364a"), 2);
    },
  });
  out["imp.png"] = makeMinion128({
    armor: C("#69706a"), trim: C("#949c95"), cloth: C("#4f544f"), skin: C("#7a827b"),
    eye: C("#75ffaa"), plume: C("#858c86"), weapon: C("#8c96a1"), shield: C("#525752"),
    custom: (cv) => {
      for (let x = 4; x < 44; x += 8) cv.drawLine(x, 0, x + 2, 31, C("#464d47"), 1);
    },
  });
  out["kindred_of_rot.png"] = makeMinion128({
    armor: C("#c4b6a1"), trim: C("#8c3b32"), cloth: C("#8f7e6b"), skin: C("#cfc2ae"),
    eye: C("#ff5533"), plume: C("#b39f86"), weapon: C("#a84332"), shield: C("#d95e42"),
    custom: (cv) => {
      for (let y = 4; y < 30; y += 5) cv.drawLine(0, y, 47, y, C("#756352"), 1);
      cv.drawGlow(96, 96, 18, [235, 70, 50, 140]);
    },
  });

  // === v4.0 NPC 8体 (128x128) ===
  out["npc_melina.png"] = makeMinion128({
    armor: C("#4a362c"), trim: C("#d9b45a"), cloth: C("#2e221d"), skin: C("#edd4c2"),
    eye: C("#ffbe44"), plume: C("#5c4438"), weapon: C("#4a362c"), shield: C("#d9b45a"),
    custom: (cv) => {
      cv.fillRect(61, 11, 3, 2, C("#2b201b")); // 左眼閉じ・印
    },
  });
  out["npc_hewg.png"] = makeMinion128({
    armor: C("#5c4433"), trim: C("#9e8268"), cloth: C("#3b281c"), skin: C("#6e5b4f"),
    eye: C("#ffd56b"), plume: C("#c4b49a"), weapon: C("#7a828f"), shield: C("#4d535e"),
  });
  out["npc_roderika.png"] = makeMinion128({
    armor: C("#9e222b"), trim: C("#e0b860"), cloth: C("#6e1820"), skin: C("#f2dac9"),
    eye: C("#75b8ff"), plume: C("#f2d06b"), weapon: C("#9e222b"), shield: C("#e0b860"),
  });
  out["npc_twin_maidens.png"] = makeMinion128({
    armor: C("#2b252c"), trim: C("#c9b078"), cloth: C("#17141a"), skin: C("#d9d0c7"),
    eye: C("#8c847c"), plume: C("#e6dfd5"), weapon: C("#d9b44a"), shield: C("#f5d76e"),
  });
  out["npc_gideon.png"] = makeMinion128({
    armor: C("#3a3e47"), trim: C("#c9b478"), cloth: C("#21242b"), skin: C("#5c616e"),
    eye: C("#ffd266"), plume: C("#aeb5c2"), weapon: C("#c99d3b"), shield: C("#525866"),
    custom: (cv) => {
      for (let i = 0; i < 6; i++) cv.fillCircle(8 + i * 6, 18, 2.5, C("#d9c48a"));
    },
  });
  out["npc_ranni.png"] = makeMinion128({
    armor: C("#e6eff8"), trim: C("#a8d6f0"), cloth: C("#c8d9eb"), skin: C("#9ec7eb"),
    eye: C("#7ce8ff"), plume: C("#f2f7fc"), weapon: C("#a8e6ff"), shield: C("#e6eff8"),
    custom: (cv) => {
      cv.fillRect(61, 11, 2, 2, C("#5c7a99"));
    },
  });
  out["npc_alexander.png"] = makeMinion128({
    armor: C("#9c6b46"), trim: C("#e0b84f"), cloth: C("#754d30"), skin: C("#b5212b"),
    eye: C("#ffe066"), plume: C("#c9242e"), weapon: C("#9c6b46"), shield: C("#d9a941"),
    custom: (cv) => {
      cv.fillGradientRect(0, 0, 48, 32, C("#a8744c"), C("#754d30"));
      cv.drawLine(0, 8, 47, 8, C("#e0b84f"), 2);
      cv.drawLine(0, 24, 47, 24, C("#e0b84f"), 2);
      cv.drawCircleRing(20, 16, 6, 1.5, C("#f5d76e"));
      cv.fillGradientRect(48, 0, 48, 32, C("#b5212b"), C("#6e1015"));
    },
  });
  out["npc_kale.png"] = makeMinion128({
    armor: C("#9e242a"), trim: C("#e6d8c3"), cloth: C("#5c4435"), skin: C("#e3cbb8"),
    eye: C("#ffd56b"), plume: C("#f2f5fa"), weapon: C("#6b4c32"), shield: C("#c99d3b"),
  });

  // === v4.0 霊体 3種 (128x128 青白い霊体) ===
  out["spirit_wolf.png"] = makeMinion128({
    armor: C("#8ad4f5"), trim: C("#dcf7ff"), cloth: C("#549cc4"), skin: C("#9ee2ff"),
    eye: C("#ffffff"), plume: C("#c8f4ff"), weapon: C("#b8efff"), shield: C("#75c8eb"),
    custom: (cv) => {
      cv.drawGlow(64, 64, 48, [140, 235, 255, 95]);
    },
  });
  out["spirit_mimic.png"] = makeMinion128({
    armor: C("#a4d8f2"), trim: C("#e6fbff"), cloth: C("#639ec4"), skin: C("#bfeaff"),
    eye: C("#ffffff"), plume: C("#d8f6ff"), weapon: C("#d4f4ff"), shield: C("#8cc8e8"),
    custom: (cv) => {
      cv.drawGlow(64, 64, 48, [160, 240, 255, 100]);
    },
  });
  out["spirit_tiche.png"] = makeMinion128({
    armor: C("#628fb8"), trim: C("#b8ecff"), cloth: C("#3b648c"), skin: C("#8bc6e8"),
    eye: C("#ff5e6c"), plume: C("#a8e2ff"), weapon: C("#ff4757"), shield: C("#9ee8ff"),
    custom: (cv) => {
      cv.drawLine(0, 72, 63, 118, C("#ff4757"), 2);
      cv.drawGlow(64, 64, 46, [120, 220, 255, 95]);
    },
  });

  // === v4.0 霊馬トレント (128x128) ===
  out["torrent.png"] = makeMinion128({
    armor: C("#4a382c"), trim: C("#d9a941"), cloth: C("#6e4429"), skin: C("#382920"),
    eye: C("#8ceeff"), plume: C("#b8c8d8"), weapon: C("#5c3a22"), shield: C("#8ceeff"),
    custom: (cv) => {
      // 馬体・鞍・角のアクセント
      cv.fillGradientRect(0, 0, 48, 32, C("#4d3a2e"), C("#291e17"));
      cv.fillRect(10, 8, 28, 16, C("#754224")); // 鞍
      cv.drawLine(10, 16, 38, 16, C("#d9a941"), 2);
      cv.fillGradientRect(96, 0, 32, 32, C("#d8e6f0"), C("#88b8d4")); // 角
      cv.fillGradientRect(64, 64, 64, 64, C("#6e482c"), C("#3d2616")); // 鞍袋
    },
  });

  // ==========================================
  // ボス 9体: 256x256 高精細独立UV
  // ==========================================
  // 1. ツリーガード (黄金甲冑馬＋騎馬騎士＋大盾＋黄金ハルバード)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 騎士黄金甲冑
    cv.fillGradientRect(0, 0, 96, 64, C("#d9ad44"), C("#7a5917"));
    for (let y = 8; y < 60; y += 10) cv.drawLine(0, y, 95, y, C("#fff0a8"), 1.5);
    // [96..191, 0..63] 騎士兜＆白金立て髪
    cv.fillGradientRect(96, 0, 64, 64, C("#e0b84f"), C("#8c651c"));
    cv.fillRect(108, 16, 12, 3, C("#1a1612"));
    cv.fillRect(110, 16, 3, 2, C("#ffe373"));
    cv.fillGradientRect(160, 0, 32, 64, C("#eef4fc"), C("#aeb8c7"));
    // [0..127, 64..127] 黄金甲冑馬ボディ＆馬鎧
    cv.fillGradientRect(0, 64, 128, 64, C("#cfa23a"), C("#6e4e14"));
    cv.drawLine(0, 90, 127, 90, C("#fff2b3"), 2);
    cv.fillRect(0, 108, 128, 16, C("#751b22")); // 緋色の馬衣縁
    // [0..127, 128..191] 馬脚＆騎士腕＆白毛尻尾
    cv.fillGradientRect(0, 128, 128, 64, C("#5c442c"), C("#b58932"));
    // [128..255, 128..191] 黄金樹の大盾
    cv.fillGradientRect(128, 128, 128, 64, C("#e8c358"), C("#8c621b"));
    cv.drawLine(192, 134, 192, 186, C("#fff7bf"), 3);
    cv.drawCircleRing(192, 158, 16, 2, C("#fff0a8"));
    // [192..255, 0..127] 黄金のハルバード
    cv.fillGradientRect(192, 0, 64, 128, C("#f5d76e"), C("#9e701e"));
    cv.drawLine(224, 0, 224, 127, C("#fffbe0"), 3);
    // [0..255, 192..255] マント・装飾
    cv.fillGradientRect(0, 192, 256, 64, C("#801b22"), C("#3d0b0f"));
    cv.addNoise(501, 6);
    out["tree_sentinel.png"] = cv.toPngBuffer();
  }

  // 2. 忌み鬼、マルギット (256x256 強化版)
  {
    const cv = new Canvas(256, 256);
    cv.fillGradientRect(0, 0, 96, 64, C("#544b42"), C("#29231e"));
    for (let y = 8; y < 60; y += 10) cv.drawLine(0, y, 95, y, C("#827361"), 1.5);
    cv.fillGradientRect(96, 0, 64, 64, C("#6b5c50"), C("#3d332c"));
    cv.fillRect(108, 18, 6, 4, C("#ffbe3b"));
    cv.fillRect(124, 18, 6, 4, C("#2b211a"));
    cv.fillGradientRect(160, 0, 32, 64, C("#c7b695"), C("#70624d"));
    for (let y = 4; y < 60; y += 6) cv.drawLine(160, y, 191, y + 2, C("#5c4e3d"), 1);
    cv.fillGradientRect(0, 64, 128, 64, C("#5e4d3d"), C("#261d17"));
    for (let x = 4; x < 124; x += 10) cv.drawLine(x, 64, x + 6, 127, C("#3b2d23"), 2);
    cv.fillGradientRect(0, 128, 128, 64, C("#4d4239"), C("#261f1a"));
    cv.fillGradientRect(192, 0, 64, 128, C("#6b4c30"), C("#362415"));
    cv.drawLine(200, 0, 200, 127, C("#8c6542"), 2);
    cv.fillGradientRect(128, 128, 128, 128, C("#ffe366"), C("#ff9e14"));
    cv.drawGlow(192, 192, 54, [255, 240, 140, 200]);
    cv.addNoise(303, 8);
    out["margit.png"] = cv.toPngBuffer();
  }

  // 3. 星砕きのラダーン (愛馬レナード＋巨体黒金鎧＋赤立て髪＋二刀星砕き)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 黒金重鎧胴体
    cv.fillGradientRect(0, 0, 96, 64, C("#2b262e"), C("#120f14"));
    for (let y = 6; y < 60; y += 9) cv.drawLine(0, y, 95, y, C("#d9a941"), 2);
    cv.drawCircleRing(32, 32, 12, 2, C("#f5d76e")); // 獅子紋
    // [96..159, 0..63] 兜・顔
    cv.fillGradientRect(96, 0, 64, 64, C("#c99d3b"), C("#634514"));
    cv.fillRect(108, 22, 6, 4, C("#ff9933"));
    cv.fillRect(126, 22, 6, 4, C("#ff9933"));
    // [160..191, 0..63] 赤い立て髪＆大角
    cv.fillGradientRect(160, 0, 32, 64, C("#d92121"), C("#6e0d0d"));
    for (let x = 162; x < 190; x += 4) cv.drawLine(x, 0, x - 2, 63, C("#ff4d4d"), 1);
    // [0..127, 64..127] ボロ赤マント
    cv.fillGradientRect(0, 64, 128, 64, C("#7a151b"), C("#2e0609"));
    // [0..127, 128..191] 腕・脚鎧
    cv.fillGradientRect(0, 128, 128, 64, C("#3b323d"), C("#c99d3b"));
    // [128..255, 128..191] 愛馬レナード（痩せた黒茶馬）
    cv.fillGradientRect(128, 128, 128, 64, C("#5c4438"), C("#2e2019"));
    cv.fillRect(140, 140, 8, 4, C("#d9c2a3"));
    // [192..255, 0..127] 星砕きの大剣（紫重力紋）
    cv.fillGradientRect(192, 0, 64, 128, C("#2a2433"), C("#6b5980"));
    cv.drawLine(224, 0, 224, 127, C("#d49eff"), 3);
    cv.drawCircleRing(224, 64, 14, 2, C("#e2b8ff"));
    cv.fillGradientRect(0, 192, 256, 64, C("#c99d3b"), C("#5c3d12"));
    cv.addNoise(502, 7);
    out["radahn.png"] = cv.toPngBuffer();
  }

  // 4. 血の君主、モーグ (巻き角＋黒金聖衣＋黒堕天使翼＋三叉聖槍)
  {
    const cv = new Canvas(256, 256);
    cv.fillGradientRect(0, 0, 96, 64, C("#1b161c"), C("#0a080c"));
    for (let y = 8; y < 60; y += 8) cv.drawLine(0, y, 95, y, C("#d9a941"), 2);
    cv.fillGradientRect(96, 0, 64, 64, C("#5c4e4a"), C("#2e2524"));
    cv.fillRect(108, 18, 6, 4, C("#ff2433"));
    cv.fillRect(126, 18, 6, 4, C("#ff2433"));
    // [160..191, 0..63] 巻き角
    cv.fillGradientRect(160, 0, 32, 64, C("#c9b89c"), C("#594d3c"));
    // [0..127, 64..127] 血の王朝紅衣
    cv.fillGradientRect(0, 64, 128, 64, C("#6e0d16"), C("#240307"));
    cv.drawLine(0, 120, 127, 120, C("#d9a941"), 3);
    // [0..127, 128..191] 黒き堕天使翼
    cv.fillGradientRect(0, 128, 128, 64, C("#141217"), C("#2b2630"));
    for (let x = 4; x < 124; x += 8) cv.drawLine(x, 128, x + 4, 191, C("#09080a"), 2);
    // [192..255, 0..127] モーグウィンの聖槍
    cv.fillGradientRect(192, 0, 64, 128, C("#800f1b"), C("#ff364a"));
    cv.drawLine(224, 0, 224, 127, C("#d9a941"), 3);
    cv.fillGradientRect(128, 128, 128, 128, C("#1a161c"), C("#9e1422"));
    cv.addNoise(503, 7);
    out["mohg.png"] = cv.toPngBuffer();
  }

  // 5. 最初の王、ゴッドフレイ (王＋白銀獅子セローシュ＋両刃王斧)
  {
    const cv = new Canvas(256, 256);
    cv.fillGradientRect(0, 0, 96, 64, C("#d9b354"), C("#6e531b"));
    cv.fillRect(24, 12, 48, 36, C("#4b78a8")); // 青布タペストリ
    cv.drawLine(0, 14, 95, 14, C("#fff0a8"), 2);
    cv.fillGradientRect(96, 0, 64, 64, C("#c79b78"), C("#8a664b"));
    cv.fillRect(108, 18, 5, 3, C("#fff0a8"));
    cv.fillRect(126, 18, 5, 3, C("#fff0a8"));
    // [160..191, 0..63] 白銀髪・髭＆王冠
    cv.fillGradientRect(160, 0, 32, 64, C("#edf2fa"), C("#9aa5b5"));
    cv.fillRect(160, 0, 32, 12, C("#f5d76e"));
    // [0..127, 64..127] 白金縁マント
    cv.fillGradientRect(0, 64, 128, 64, C("#e0e6f0"), C("#828b99"));
    cv.drawLine(0, 118, 127, 118, C("#d9a941"), 3);
    // [128..255, 128..191] 背中の白銀霊獅子セローシュ
    cv.fillGradientRect(128, 128, 128, 64, C("#d4e9ff"), C("#7397bd"));
    cv.drawGlow(192, 160, 36, [180, 225, 255, 160]);
    cv.fillRect(164, 144, 6, 4, C("#ffffff"));
    cv.fillRect(184, 144, 6, 4, C("#ffffff"));
    // [0..127, 128..191] 腕・脚
    cv.fillGradientRect(0, 128, 128, 64, C("#b5896b"), C("#d9b354"));
    // [192..255, 0..127] ゴッドフレイの王斧
    cv.fillGradientRect(192, 0, 64, 128, C("#b58932"), C("#ffe384"));
    cv.drawLine(224, 0, 224, 127, C("#fffbe0"), 3);
    cv.addNoise(504, 6);
    out["godfrey.png"] = cv.toPngBuffer();
  }

  // 6. 黒き剣のマリケス (256x256 強化版)
  {
    const cv = new Canvas(256, 256);
    cv.fillGradientRect(0, 0, 96, 64, C("#1b1921"), C("#09080c"));
    for (let y = 6; y < 60; y += 10) cv.drawLine(0, y, 95, y, C("#c99d3b"), 2);
    cv.fillGradientRect(96, 0, 96, 64, C("#1f1d24"), C("#0c0a0e"));
    cv.drawLine(96, 10, 191, 10, C("#d9ad45"), 2);
    cv.fillRect(112, 20, 6, 4, C("#ff2424"));
    cv.fillRect(128, 20, 6, 4, C("#ff2424"));
    cv.fillGradientRect(0, 64, 128, 64, C("#2a2024"), C("#120c0f"));
    cv.fillGradientRect(0, 128, 128, 64, C("#19171e"), C("#0b0a0d"));
    cv.drawLine(0, 144, 127, 144, C("#c99d3b"), 2);
    cv.fillGradientRect(128, 128, 128, 128, C("#e4ebf5"), C("#8e99a8"));
    for (let x = 132; x < 252; x += 6) cv.drawLine(x, 128, x - 3, 255, C("#ffffff"), 1);
    cv.fillGradientRect(192, 0, 64, 128, C("#170b0f"), C("#4d0a12"));
    cv.drawLine(224, 0, 224, 127, C("#ff332b"), 4);
    for (let y = 12; y < 120; y += 14) cv.drawLine(204, y, 244, y + 8, C("#ff5533"), 2);
    cv.addNoise(404, 6);
    out["maliketh.png"] = cv.toPngBuffer();
  }

  // 7. 竜王プラキドサクス (双頭長い首＆龍頭＋4枚翼＋黄金鱗＋長尾)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 岩鱗・黄金胸鱗
    cv.fillGradientRect(0, 0, 96, 64, C("#6b5c4f"), C("#2e2620"));
    for (let y = 6; y < 60; y += 8) cv.drawLine(0, y, 95, y, C("#c99a3b"), 1.5);
    // [96..191, 0..63] 龍頭＆黄金角
    cv.fillGradientRect(96, 0, 64, 64, C("#756352"), C("#382d24"));
    cv.fillRect(108, 16, 6, 4, C("#ffd24d"));
    cv.fillRect(126, 16, 6, 4, C("#ffd24d"));
    cv.fillGradientRect(160, 0, 32, 64, C("#d9aa43"), C("#735318"));
    // [0..127, 64..127] 4枚翼（岩鱗＋黄金膜）
    cv.fillGradientRect(0, 64, 128, 64, C("#5c4a3d"), C("#b38436"));
    for (let x = 8; x < 124; x += 16) cv.drawLine(x, 64, x, 127, C("#2e231c"), 2);
    // [0..127, 128..191] 四肢＆長尾
    cv.fillGradientRect(0, 128, 128, 64, C("#4d4138"), C("#261e19"));
    // [192..255, 0..127] 古竜の赤雷＆黄金背棘
    cv.fillGradientRect(192, 0, 64, 128, C("#8c1418"), C("#ffd059"));
    cv.drawLine(210, 0, 238, 127, C("#ff3b30"), 3);
    // [128..255, 128..255] 黄金鱗腹・翼光脈
    cv.fillGradientRect(128, 128, 128, 128, C("#cfa144"), C("#5c4318"));
    cv.addNoise(505, 8);
    out["placidusax.png"] = cv.toPngBuffer();
  }

  // 8. ミケラの刃、マレニア (黄金翼兜＋赤長髪＋義手刀＋朱い蝶翼)
  {
    const cv = new Canvas(256, 256);
    // [0..95, 0..63] 緋色戦衣＆黄金装飾
    cv.fillGradientRect(0, 0, 96, 64, C("#7a1b22"), C("#3d0b0f"));
    cv.drawLine(24, 0, 24, 63, C("#e8c35f"), 2);
    // [96..159, 0..63] 黄金翼兜＆顔
    cv.fillGradientRect(96, 0, 64, 64, C("#e0b84f"), C("#8c621b"));
    cv.fillRect(108, 22, 16, 4, C("#f0d8c0"));
    // [160..191, 0..63] 長い紅髪
    cv.fillGradientRect(160, 0, 32, 64, C("#b52126"), C("#5c0d11"));
    for (let x = 162; x < 190; x += 4) cv.drawLine(x, 0, x, 63, C("#e03c3c"), 1);
    // [0..127, 64..127] 黄金の義手＆義手刀
    cv.fillGradientRect(0, 64, 128, 64, C("#e0b548"), C("#8c651c"));
    cv.fillGradientRect(64, 64, 64, 64, C("#f5d76e"), C("#fff9d6"));
    // [128..255, 128..255] 朱い腐敗の蝶翼（紅橙グラデ＋発光脈）
    cv.fillGradientRect(128, 128, 128, 128, C("#d93829"), C("#ff9e44"));
    cv.drawGlow(192, 192, 54, [255, 120, 70, 175]);
    for (let i = 0; i < 8; i++) {
      cv.drawLine(128, 192, 255, 136 + i * 16, C("#fff0a8"), 2);
    }
    // [0..127, 128..191] 脚・マント裾
    cv.fillGradientRect(0, 128, 128, 64, C("#5c1419"), C("#d9b44a"));
    cv.fillGradientRect(192, 0, 64, 128, C("#e8c35f"), C("#fff3b8"));
    cv.addNoise(506, 6);
    out["malenia.png"] = cv.toPngBuffer();
  }

  // 9. エルデの獣 (256x256 強化版)
  {
    const cv = new Canvas(256, 256);
    cv.fillGradientRect(0, 0, 192, 256, C("#080d26"), C("#18295c"));
    for (let i = 0; i < 52; i++) {
      const gx = (i * 47 + 19) % 184;
      const gy = (i * 67 + 13) % 244;
      cv.drawGlow(gx, gy, 22, [85, 155, 255, 78]);
    }
    for (let y = 12; y < 244; y += 20) cv.drawLine(8, y, 180, y + 10, C("#ffd966"), 1.5);
    cv.drawCircleRing(48, 96, 18, 2, C("#ffe885"));
    cv.drawCircleRing(36, 108, 14, 2, C("#ffd048"));
    cv.drawCircleRing(60, 108, 14, 2, C("#ffd048"));
    cv.drawGlow(48, 96, 26, [255, 225, 100, 150]);
    for (let i = 0; i < 260; i++) {
      const sx = (i * 53 + 11) % 190;
      const sy = (i * 89 + 17) % 250;
      cv.setPixel(sx, sy, i % 3 === 0 ? C("#fff7b8") : C("#9be8ff"));
    }
    cv.fillGradientRect(192, 0, 64, 256, C("#fff7b2"), C("#f2ae2e"));
    cv.drawGlow(224, 128, 36, [255, 240, 150, 165]);
    for (let y = 8; y < 248; y += 16) cv.drawLine(196, y, 252, y + 8, C("#ffffff"), 2);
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
