import { Canvas } from "./png.mjs";

// ==========================================
// 1. 64x64 透過パーティクル用 PNG 21種生成
// ==========================================
export function generateParticleTextures() {
  const out = {};

  // 1. slash_arc.png: 鋭い三日月斬撃弧
  {
    const cv = new Canvas(64, 64);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        // 弧を描く中心点 (26, 32) と少しずらした内側円 (18, 32) の差分で鋭い三日月
        const dOuter = Math.hypot(x - 24, (y - 32) * 0.85);
        const dInner = Math.hypot(x - 16, (y - 32) * 0.92);
        if (dOuter <= 28 && dInner >= 18 && x >= 20) {
          const core = Math.max(0, 1 - Math.abs(dOuter - 23.5) / 4.5);
          const taper = Math.max(0, 1 - Math.abs(y - 32) / 31);
          const alpha = Math.min(255, Math.round((core * 0.8 + 0.2) * taper * 255));
          const bright = Math.min(255, Math.round(180 + core * 75));
          cv.setPixel(x, y, [bright, bright, 255, alpha]);
        }
      }
    }
    cv.drawGlow(44, 32, 18, [255, 255, 255, 110]);
    out["slash_arc.png"] = cv.toPngBuffer();
  }

  // 2. golden_wave.png: 黄金波紋・二重光弧
  {
    const cv = new Canvas(64, 64);
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      const angle = (t - 0.5) * Math.PI * 0.85;
      const x1 = 22 + Math.cos(angle) * 26;
      const y1 = 32 + Math.sin(angle) * 28;
      cv.drawGlow(x1, y1, 5, [255, 240, 150, 150]);
      cv.fillCircle(x1, y1, 2.4, [255, 252, 220, 240]);

      const x2 = 14 + Math.cos(angle) * 20;
      const y2 = 32 + Math.sin(angle) * 22;
      cv.fillCircle(x2, y2, 1.3, [255, 225, 110, 180]);
    }
    out["golden_wave.png"] = cv.toPngBuffer();
  }

  // 3. red_lightning.png: 紅雷の電撃稲妻
  {
    const cv = new Canvas(64, 64);
    const segs = [
      [32, 4, 24, 18],
      [24, 18, 38, 28],
      [38, 28, 20, 42],
      [20, 42, 34, 58],
      // 分岐
      [24, 18, 12, 26],
      [38, 28, 52, 36],
      [20, 42, 10, 52],
    ];
    for (const [x0, y0, x1, y1] of segs) {
      cv.drawLine(x0, y0, x1, y1, [255, 50, 50, 140], 5);
      cv.drawLine(x0, y0, x1, y1, [255, 180, 160, 220], 3);
      cv.drawLine(x0, y0, x1, y1, [255, 245, 245, 255], 1);
    }
    out["red_lightning.png"] = cv.toPngBuffer();
  }

  // 4. blood_ring.png: 呪血・爆発の飛沫リング
  {
    const cv = new Canvas(64, 64);
    cv.drawCircleRing(32, 32, 22, 5, [215, 25, 40, 180]);
    cv.drawCircleRing(32, 32, 22, 2, [255, 120, 130, 245]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx = 32 + Math.cos(a) * (24 + (i % 3) * 2);
      const ry = 32 + Math.sin(a) * (24 + (i % 3) * 2);
      cv.fillCircle(rx, ry, 1.8, [255, 70, 85, 220]);
    }
    out["blood_ring.png"] = cv.toPngBuffer();
  }

  // 5. gravity_sigil.png: 重力魔術紋章
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [160, 75, 255, 110]);
    cv.drawCircleRing(32, 32, 24, 2.5, [210, 145, 255, 235]);
    cv.drawCircleRing(32, 32, 15, 1.8, [235, 195, 255, 220]);
    cv.drawLine(8, 32, 56, 32, [225, 170, 255, 200], 1.5);
    cv.drawLine(32, 8, 32, 56, [225, 170, 255, 200], 1.5);
    cv.drawLine(15, 15, 49, 49, [195, 120, 255, 175], 1);
    cv.drawLine(49, 15, 15, 49, [195, 120, 255, 175], 1);
    out["gravity_sigil.png"] = cv.toPngBuffer();
  }

  // 6. comet_star.png: 彗星アズールの蒼白星芒
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [70, 225, 255, 170]);
    cv.drawLine(4, 32, 60, 32, [200, 252, 255, 235], 2.5);
    cv.drawLine(32, 4, 32, 60, [200, 252, 255, 235], 2.5);
    cv.drawLine(14, 14, 50, 50, [130, 235, 255, 185], 1.5);
    cv.drawLine(50, 14, 14, 50, [130, 235, 255, 185], 1.5);
    cv.fillCircle(32, 32, 6, [255, 255, 255, 255]);
    out["comet_star.png"] = cv.toPngBuffer();
  }

  // 7. rot_petal.png: 朱い腐敗の花弁
  {
    const cv = new Canvas(64, 64);
    const drawPetal = (cx, cy, rx, ry, col) => {
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const nx = dx / rx;
          const ny = dy / ry;
          if (nx * nx + ny * ny <= 1) {
            cv.setPixel(cx + dx, cy + dy, col);
          }
        }
      }
    };
    drawPetal(32, 18, 7, 11, [235, 65, 55, 235]);
    drawPetal(19, 34, 9, 6, [215, 45, 45, 220]);
    drawPetal(45, 34, 9, 6, [245, 95, 70, 220]);
    drawPetal(32, 46, 7, 10, [225, 55, 50, 230]);
    cv.fillCircle(32, 32, 4, [255, 210, 130, 240]);
    out["rot_petal.png"] = cv.toPngBuffer();
  }

  // 8. shockwave_ring.png: 土煙＆衝撃波リング
  {
    const cv = new Canvas(64, 64);
    cv.drawCircleRing(32, 32, 24, 6, [210, 205, 195, 165]);
    cv.drawCircleRing(32, 32, 24, 2.5, [255, 250, 240, 235]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      cv.drawLine(
        32 + Math.cos(a) * 14,
        32 + Math.sin(a) * 14,
        32 + Math.cos(a) * 29,
        32 + Math.sin(a) * 29,
        [240, 235, 225, 170],
        1.5
      );
    }
    out["shockwave_ring.png"] = cv.toPngBuffer();
  }

  // 9. stance_break_ring.png: 体勢崩し黄金光輪
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 30, [255, 215, 75, 130]);
    cv.drawCircleRing(32, 32, 24, 3.5, [255, 200, 50, 230]);
    cv.drawCircleRing(32, 32, 24, 1.5, [255, 252, 210, 255]);
    cv.drawCircleRing(32, 32, 16, 2.0, [255, 230, 120, 215]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cv.drawLine(
        32 + Math.cos(a) * 14,
        32 + Math.sin(a) * 14,
        32 + Math.cos(a) * 30,
        32 + Math.sin(a) * 30,
        [255, 245, 175, 225],
        2
      );
    }
    cv.fillCircle(32, 32, 4, [255, 255, 240, 255]);
    out["stance_break_ring.png"] = cv.toPngBuffer();
  }

  // 10. critical_strike.png: 致命の一撃閃光
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [255, 160, 60, 165]);
    cv.drawLine(6, 58, 58, 6, [255, 75, 45, 210], 5);
    cv.drawLine(6, 58, 58, 6, [255, 240, 160, 255], 2);
    cv.drawLine(10, 10, 54, 54, [255, 195, 80, 215], 3);
    cv.drawLine(32, 4, 32, 60, [255, 252, 220, 225], 2);
    cv.drawLine(4, 32, 60, 32, [255, 230, 150, 215], 2);
    cv.fillCircle(32, 32, 7, [255, 255, 245, 255]);
    out["critical_strike.png"] = cv.toPngBuffer();
  }

  // 11. ghostflame_wave.png: 死かき棒の青白霊炎
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 36, 26, [120, 210, 255, 140]);
    for (let y = 10; y <= 54; y++) {
      const t = (y - 10) / 44;
      const halfW = Math.sin(t * Math.PI) * 16 + Math.sin(t * Math.PI * 3) * 3;
      const sway = Math.sin(t * Math.PI * 2) * 4;
      for (let x = Math.round(32 + sway - halfW); x <= Math.round(32 + sway + halfW); x++) {
        const dist = Math.abs(x - (32 + sway)) / Math.max(1, halfW);
        const col = dist < 0.45 ? [240, 252, 255, 245] : dist < 0.75 ? [140, 215, 255, 210] : [40, 65, 95, 175];
        cv.setPixel(x, y, col);
      }
    }
    cv.fillCircle(32, 36, 5, [255, 255, 255, 255]);
    out["ghostflame_wave.png"] = cv.toPngBuffer();
  }

  // 12. angel_wings_slash.png: 翼の鎌の光翼斬撃
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [255, 240, 165, 130]);
    // 羽根状の光翼弧（左右対称の羽根筋）
    for (let i = 0; i < 6; i++) {
      const off = i * 4;
      cv.drawLine(32, 46 - off * 0.5, 6 + off, 14 + off * 0.9, [255, 245, 195, 230], 2);
      cv.drawLine(32, 46 - off * 0.5, 58 - off, 14 + off * 0.9, [255, 245, 195, 230], 2);
    }
    cv.drawCircleRing(32, 36, 20, 2.5, [255, 255, 235, 240]);
    out["angel_wings_slash.png"] = cv.toPngBuffer();
  }

  // 13. thundercloud_dash.png: 竜王岩剣の赤雷雲
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [70, 22, 26, 175]);
    cv.fillCircle(24, 34, 13, [48, 28, 34, 210]);
    cv.fillCircle(38, 30, 14, [58, 30, 36, 210]);
    cv.fillCircle(32, 24, 12, [68, 34, 40, 205]);
    const bolts = [
      [18, 12, 30, 28],
      [30, 28, 22, 38],
      [22, 38, 42, 54],
      [46, 12, 34, 30],
      [34, 30, 48, 42],
    ];
    for (const [x0, y0, x1, y1] of bolts) {
      cv.drawLine(x0, y0, x1, y1, [255, 45, 40, 190], 4);
      cv.drawLine(x0, y0, x1, y1, [255, 225, 210, 255], 1.5);
    }
    out["thundercloud_dash.png"] = cv.toPngBuffer();
  }

  // 14. scarlet_aeonia.png: マレニアの朱いエオニア蓮華
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 30, [245, 65, 50, 135]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = 32 + Math.cos(a) * 17;
      const py = 32 + Math.sin(a) * 17;
      cv.fillCircle(px, py, 7.5, i % 2 === 0 ? [230, 48, 42, 235] : [248, 95, 62, 225]);
      cv.drawLine(32, 32, px + Math.cos(a) * 6, py + Math.sin(a) * 6, [255, 195, 120, 220], 1.5);
    }
    cv.fillCircle(32, 32, 8, [255, 190, 90, 245]);
    cv.fillCircle(32, 32, 4, [255, 245, 190, 255]);
    out["scarlet_aeonia.png"] = cv.toPngBuffer();
  }

  // 15. earthshaker_wave.png: ゴッドフレイの地割れ衝撃波
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [255, 185, 65, 135]);
    cv.drawCircleRing(32, 32, 23, 5, [195, 135, 55, 200]);
    cv.drawCircleRing(32, 32, 23, 2, [255, 230, 145, 250]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const mx = 32 + Math.cos(a + 0.15) * 16;
      const my = 32 + Math.sin(a + 0.15) * 16;
      cv.drawLine(32, 32, mx, my, [255, 215, 110, 225], 2);
      cv.drawLine(mx, my, 32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30, [255, 245, 185, 235], 1.5);
    }
    out["earthshaker_wave.png"] = cv.toPngBuffer();
  }

  // 16. black_flame.png: 神肌の白黒・黒炎
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 34, 28, [235, 240, 250, 120]);
    for (let y = 8; y <= 54; y++) {
      const t = (y - 8) / 46;
      const halfW = Math.sin(t * Math.PI) * 16 + Math.sin(t * Math.PI * 3.5) * 3;
      const sway = Math.sin(t * Math.PI * 2.2) * 4;
      for (let x = Math.round(32 + sway - halfW); x <= Math.round(32 + sway + halfW); x++) {
        const dist = Math.abs(x - (32 + sway)) / Math.max(1, halfW);
        const col =
          dist < 0.36
            ? [12, 12, 16, 250]
            : dist < 0.72
              ? [240, 244, 255, 240]
              : [42, 42, 52, 185];
        cv.setPixel(x, y, col);
      }
    }
    cv.fillCircle(32, 38, 4.5, [8, 8, 12, 255]);
    out["black_flame.png"] = cv.toPngBuffer();
  }

  // 17. frenzied_flame.png: 狂い火の黄金橙炎
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 34, 28, [255, 165, 20, 155]);
    for (let y = 8; y <= 55; y++) {
      const t = (y - 8) / 47;
      const halfW = Math.sin(t * Math.PI) * 15 + Math.cos(t * Math.PI * 4) * 3;
      const sway = Math.cos(t * Math.PI * 2.5) * 4;
      for (let x = Math.round(32 + sway - halfW); x <= Math.round(32 + sway + halfW); x++) {
        const dist = Math.abs(x - (32 + sway)) / Math.max(1, halfW);
        const col =
          dist < 0.4
            ? [255, 245, 140, 250]
            : dist < 0.75
              ? [255, 150, 20, 230]
              : [195, 45, 12, 185];
        cv.setPixel(x, y, col);
      }
    }
    cv.drawCircleRing(32, 36, 13, 2, [255, 230, 90, 215]);
    out["frenzied_flame.png"] = cv.toPngBuffer();
  }

  // 18. golden_discus.png: 光輪の黄金リング
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 29, [255, 225, 95, 135]);
    cv.drawCircleRing(32, 32, 22, 4.5, [255, 215, 65, 235]);
    cv.drawCircleRing(32, 32, 22, 2.0, [255, 255, 225, 255]);
    cv.drawCircleRing(32, 32, 12, 1.5, [255, 235, 130, 215]);
    cv.drawLine(8, 32, 56, 32, [255, 245, 185, 185], 1.5);
    cv.drawLine(32, 8, 32, 56, [255, 245, 185, 185], 1.5);
    out["golden_discus.png"] = cv.toPngBuffer();
  }

  // 19. lightning_spear.png: 黄金の雷槍
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 26, [255, 220, 85, 145]);
    const segs = [
      [10, 54, 24, 38],
      [24, 38, 30, 32],
      [30, 32, 40, 22],
      [40, 22, 54, 10],
      [24, 38, 16, 28],
      [40, 22, 50, 28],
    ];
    for (const [x0, y0, x1, y1] of segs) {
      cv.drawLine(x0, y0, x1, y1, [255, 195, 45, 190], 5);
      cv.drawLine(x0, y0, x1, y1, [255, 245, 175, 240], 2.5);
      cv.drawLine(x0, y0, x1, y1, [255, 255, 255, 255], 1);
    }
    cv.fillCircle(53, 11, 3.5, [255, 255, 245, 255]);
    out["lightning_spear.png"] = cv.toPngBuffer();
  }

  // 20. spirit_summon.png: 青白い霊体召喚陣
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 29, [110, 225, 255, 150]);
    cv.drawCircleRing(32, 32, 23, 2.5, [145, 235, 255, 235]);
    cv.drawCircleRing(32, 32, 14, 1.8, [225, 252, 255, 230]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cv.fillCircle(32 + Math.cos(a) * 23, 32 + Math.sin(a) * 23, 2.2, [245, 255, 255, 245]);
      cv.drawLine(
        32 + Math.cos(a) * 8,
        32 + Math.sin(a) * 8,
        32 + Math.cos(a) * 20,
        32 + Math.sin(a) * 20,
        [185, 245, 255, 200],
        1.5
      );
    }
    cv.fillCircle(32, 32, 4.5, [255, 255, 255, 255]);
    out["spirit_summon.png"] = cv.toPngBuffer();
  }

  // 21. rune_shatter.png: 黄金ルーン砕散光
  {
    const cv = new Canvas(64, 64);
    cv.drawGlow(32, 32, 28, [255, 215, 75, 155]);
    cv.drawCircleRing(32, 32, 18, 2.5, [255, 225, 105, 230]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const sx = 32 + Math.cos(a) * 9;
      const sy = 32 + Math.sin(a) * 9;
      const ex = 32 + Math.cos(a) * (24 + (i % 2) * 5);
      const ey = 32 + Math.sin(a) * (24 + (i % 2) * 5);
      cv.drawLine(sx, sy, ex, ey, [255, 245, 170, 235], 2);
      cv.fillCircle(ex, ey, 1.8, [255, 255, 235, 255]);
    }
    cv.fillCircle(32, 32, 5.5, [255, 255, 240, 255]);
    out["rune_shatter.png"] = cv.toPngBuffer();
  }

  return out;
}

// ==========================================
// 2. パーティクル定義生成（既存31種 + 新規6種 = 計37種）
// ==========================================
function makeParticle({
  identifier,
  texture = "textures/particle/particles",
  texSize = 128,
  maxParticles = 48,
  rate = 24,
  onceAmount = null,
  lifetime = 0.65,
  size = [0.16, 0.16],
  color = [1.0, 0.85, 0.35, 1.0],
  endColor = null,
  speed = 1.2,
  gravity = [0, 0.5, 0],
  drag = 1.5,
  shape = { type: "sphere", radius: 0.4 },
  uv = [0, 0, 8, 8],
  facingMode = "lookat_xyz",
  material = "particles_alpha",
}) {
  const emitter =
    onceAmount !== null
      ? {
          "minecraft:emitter_rate_instant": {
            num_particles: onceAmount,
          },
          "minecraft:emitter_lifetime_once": {
            active_time: 0.1,
          },
        }
      : {
          "minecraft:emitter_rate_steady": {
            spawn_rate: rate,
            max_particles: maxParticles,
          },
          "minecraft:emitter_lifetime_once": {
            active_time: 0.35,
          },
        };

  const shapeComp =
    shape.type === "point"
      ? { "minecraft:emitter_shape_point": { direction: [0, 1, 0] } }
      : {
          "minecraft:emitter_shape_sphere": {
            radius: shape.radius ?? 0.4,
            direction: shape.direction ?? "outwards",
          },
        };

  const appearanceColor = endColor
    ? {
        gradient: {
          "0.0": color,
          "1.0": endColor,
        },
      }
    : color;

  return {
    format_version: "1.10.0",
    particle_effect: {
      description: {
        identifier,
        basic_render_parameters: {
          material,
          texture,
        },
      },
      components: {
        ...emitter,
        ...shapeComp,
        "minecraft:particle_lifetime_expression": {
          max_lifetime: lifetime,
        },
        "minecraft:particle_initial_speed": speed,
        "minecraft:particle_motion_dynamic": {
          linear_acceleration: gravity,
          linear_drag_coefficient: drag,
        },
        "minecraft:particle_appearance_billboard": {
          size,
          facing_camera_mode: facingMode,
          uv: {
            texture_width: texSize,
            texture_height: texSize,
            uv: [uv[0], uv[1]],
            uv_size: [uv[2], uv[3]],
          },
        },
        "minecraft:particle_appearance_tinting": {
          color: appearanceColor,
        },
      },
    },
  };
}

function makeCustomParticle({
  identifier,
  texName,
  onceAmount = 4,
  lifetime = 0.45,
  size = [1.5, 1.5],
  color = [1.0, 1.0, 1.0, 1.0],
  endColor = [1.0, 1.0, 1.0, 0.0],
  speed = 0.6,
  gravity = [0, 0, 0],
  drag = 2.0,
  radius = 0.35,
  facingMode = "lookat_xyz",
  material = "particles_blend",
}) {
  return makeParticle({
    identifier,
    texture: `textures/particle/${texName}`,
    texSize: 64,
    uv: [0, 0, 64, 64],
    onceAmount,
    lifetime,
    size,
    color,
    endColor,
    speed,
    gravity,
    drag,
    shape: { type: "sphere", radius },
    facingMode,
    material,
  });
}

export function buildAllParticles() {
  return {
    // === 既存 11 種 ===
    "grace_aura.particle.json": makeParticle({
      identifier: "elden:grace_aura",
      onceAmount: 10,
      lifetime: 1.2,
      size: [0.14, 0.14],
      color: [1.0, 0.88, 0.32, 0.95],
      endColor: [1.0, 0.55, 0.1, 0.0],
      speed: 0.45,
      gravity: [0, 1.4, 0],
      drag: 1.0,
      shape: { type: "sphere", radius: 0.55 },
      uv: [0, 24, 8, 8],
    }),
    "grace_guidance.particle.json": makeParticle({
      identifier: "elden:grace_guidance",
      onceAmount: 14,
      lifetime: 1.1,
      size: [0.22, 0.22],
      color: [1.0, 0.92, 0.42, 1.0],
      endColor: [1.0, 0.72, 0.15, 0.0],
      speed: 0.2,
      gravity: [0, 0.35, 0],
      drag: 2.0,
      shape: { type: "sphere", radius: 0.25 },
      uv: [0, 24, 8, 8],
    }),
    "moonveil_slash.particle.json": makeParticle({
      identifier: "elden:moonveil_slash",
      onceAmount: 14,
      lifetime: 0.45,
      size: [0.26, 0.26],
      color: [0.32, 0.85, 1.0, 1.0],
      endColor: [0.12, 0.38, 0.95, 0.0],
      speed: 0.9,
      gravity: [0, 0.1, 0],
      drag: 2.5,
      shape: { type: "sphere", radius: 0.45 },
      uv: [0, 24, 8, 8],
    }),
    "blood_slash.particle.json": makeParticle({
      identifier: "elden:blood_slash",
      onceAmount: 16,
      lifetime: 0.55,
      size: [0.24, 0.24],
      color: [0.85, 0.06, 0.12, 1.0],
      endColor: [0.35, 0.01, 0.04, 0.0],
      speed: 1.6,
      gravity: [0, -2.5, 0],
      drag: 1.4,
      shape: { type: "sphere", radius: 0.45 },
      uv: [0, 0, 8, 8],
    }),
    "frost_burst.particle.json": makeParticle({
      identifier: "elden:frost_burst",
      onceAmount: 18,
      lifetime: 0.65,
      size: [0.24, 0.24],
      color: [0.7, 0.95, 1.0, 1.0],
      endColor: [0.3, 0.65, 0.95, 0.0],
      speed: 1.8,
      gravity: [0, -0.4, 0],
      drag: 1.8,
      shape: { type: "sphere", radius: 0.6 },
      uv: [0, 24, 8, 8],
    }),
    "gravity_wave.particle.json": makeParticle({
      identifier: "elden:gravity_wave",
      onceAmount: 22,
      lifetime: 0.7,
      size: [0.28, 0.28],
      color: [0.68, 0.28, 0.98, 1.0],
      endColor: [0.22, 0.05, 0.45, 0.0],
      speed: 2.2,
      gravity: [0, 0.2, 0],
      drag: 1.5,
      shape: { type: "sphere", radius: 1.2 },
      uv: [0, 24, 8, 8],
    }),
    "rot_spore.particle.json": makeParticle({
      identifier: "elden:rot_spore",
      onceAmount: 14,
      lifetime: 1.15,
      size: [0.22, 0.22],
      color: [0.88, 0.22, 0.18, 0.92],
      endColor: [0.55, 0.08, 0.12, 0.0],
      speed: 0.6,
      gravity: [0, 0.3, 0],
      drag: 2.0,
      shape: { type: "sphere", radius: 0.9 },
      uv: [0, 0, 8, 8],
    }),
    "glintstone_beam.particle.json": makeParticle({
      identifier: "elden:glintstone_beam",
      onceAmount: 12,
      lifetime: 0.35,
      size: [0.3, 0.3],
      color: [0.25, 0.92, 0.95, 1.0],
      endColor: [0.1, 0.48, 0.95, 0.0],
      speed: 0.5,
      gravity: [0, 0, 0],
      drag: 3.0,
      shape: { type: "sphere", radius: 0.3 },
      uv: [0, 24, 8, 8],
    }),
    "destined_death.particle.json": makeParticle({
      identifier: "elden:destined_death",
      onceAmount: 20,
      lifetime: 0.6,
      size: [0.28, 0.28],
      color: [0.95, 0.15, 0.12, 1.0],
      endColor: [0.08, 0.02, 0.04, 0.0],
      speed: 2.0,
      gravity: [0, 0.3, 0],
      drag: 1.4,
      shape: { type: "sphere", radius: 0.8 },
      uv: [0, 24, 8, 8],
    }),
    "elden_stars.particle.json": makeParticle({
      identifier: "elden:elden_stars",
      onceAmount: 16,
      lifetime: 0.8,
      size: [0.26, 0.26],
      color: [1.0, 0.9, 0.38, 1.0],
      endColor: [0.95, 0.65, 0.12, 0.0],
      speed: 1.3,
      gravity: [0, 0.4, 0],
      drag: 1.6,
      shape: { type: "sphere", radius: 0.7 },
      uv: [0, 24, 8, 8],
    }),
    "dodge_trail.particle.json": makeParticle({
      identifier: "elden:dodge_trail",
      onceAmount: 10,
      lifetime: 0.38,
      size: [0.18, 0.18],
      color: [0.9, 0.92, 0.98, 0.8],
      endColor: [0.6, 0.7, 0.85, 0.0],
      speed: 0.7,
      gravity: [0, 0.2, 0],
      drag: 2.5,
      shape: { type: "sphere", radius: 0.4 },
      uv: [0, 0, 8, 8],
    }),

    // === 新規 13 種（専用 64x64 透過 PNG 使用） ===
    "slash_arc_cyan.particle.json": makeCustomParticle({
      identifier: "elden:slash_arc_cyan",
      texName: "slash_arc",
      onceAmount: 3,
      lifetime: 0.32,
      size: [1.65, 1.65],
      color: [0.35, 0.92, 1.0, 1.0],
      endColor: [0.1, 0.45, 0.98, 0.0],
      speed: 0.5,
      radius: 0.25,
    }),
    "slash_arc_crimson.particle.json": makeCustomParticle({
      identifier: "elden:slash_arc_crimson",
      texName: "slash_arc",
      onceAmount: 3,
      lifetime: 0.35,
      size: [1.7, 1.7],
      color: [1.0, 0.14, 0.22, 1.0],
      endColor: [0.45, 0.02, 0.08, 0.0],
      speed: 0.6,
      radius: 0.25,
    }),
    "slash_arc_frost.particle.json": makeCustomParticle({
      identifier: "elden:slash_arc_frost",
      texName: "slash_arc",
      onceAmount: 3,
      lifetime: 0.4,
      size: [1.85, 1.85],
      color: [0.78, 0.97, 1.0, 1.0],
      endColor: [0.35, 0.72, 1.0, 0.0],
      speed: 0.5,
      radius: 0.3,
    }),
    "slash_arc_gold.particle.json": makeCustomParticle({
      identifier: "elden:slash_arc_gold",
      texName: "slash_arc",
      onceAmount: 3,
      lifetime: 0.36,
      size: [1.75, 1.75],
      color: [1.0, 0.88, 0.35, 1.0],
      endColor: [0.95, 0.62, 0.1, 0.0],
      speed: 0.6,
      radius: 0.25,
    }),
    "slash_arc_destined.particle.json": makeCustomParticle({
      identifier: "elden:slash_arc_destined",
      texName: "slash_arc",
      onceAmount: 4,
      lifetime: 0.4,
      size: [1.9, 1.9],
      color: [0.98, 0.16, 0.14, 1.0],
      endColor: [0.12, 0.02, 0.04, 0.0],
      speed: 0.8,
      radius: 0.4,
    }),
    "golden_wave.particle.json": makeCustomParticle({
      identifier: "elden:golden_wave",
      texName: "golden_wave",
      onceAmount: 3,
      lifetime: 0.55,
      size: [2.2, 2.2],
      color: [1.0, 0.92, 0.45, 1.0],
      endColor: [1.0, 0.72, 0.15, 0.0],
      speed: 0.9,
      radius: 0.35,
    }),
    "red_lightning.particle.json": makeCustomParticle({
      identifier: "elden:red_lightning",
      texName: "red_lightning",
      onceAmount: 4,
      lifetime: 0.38,
      size: [1.55, 1.55],
      color: [1.0, 0.35, 0.28, 1.0],
      endColor: [0.75, 0.05, 0.05, 0.0],
      speed: 0.4,
      radius: 0.35,
    }),
    "blasphemous_flame.particle.json": makeCustomParticle({
      identifier: "elden:blasphemous_flame",
      texName: "blood_ring",
      onceAmount: 5,
      lifetime: 0.55,
      size: [1.45, 1.45],
      color: [1.0, 0.38, 0.12, 1.0],
      endColor: [0.65, 0.05, 0.02, 0.0],
      speed: 1.1,
      gravity: [0, 1.2, 0],
      radius: 0.45,
    }),
    "bloodboon_ring.particle.json": makeCustomParticle({
      identifier: "elden:bloodboon_ring",
      texName: "blood_ring",
      onceAmount: 4,
      lifetime: 0.6,
      size: [2.3, 2.3],
      color: [0.95, 0.1, 0.18, 1.0],
      endColor: [0.35, 0.02, 0.04, 0.0],
      speed: 1.2,
      radius: 0.6,
    }),
    "gravity_ring.particle.json": makeCustomParticle({
      identifier: "elden:gravity_ring",
      texName: "gravity_sigil",
      onceAmount: 3,
      lifetime: 0.65,
      size: [2.4, 2.4],
      color: [0.76, 0.38, 1.0, 1.0],
      endColor: [0.32, 0.06, 0.65, 0.0],
      speed: 0.4,
      radius: 0.3,
    }),
    "comet_beam.particle.json": makeCustomParticle({
      identifier: "elden:comet_beam",
      texName: "comet_star",
      onceAmount: 4,
      lifetime: 0.32,
      size: [1.6, 1.6],
      color: [0.38, 0.92, 1.0, 1.0],
      endColor: [0.1, 0.42, 0.98, 0.0],
      speed: 0.35,
      radius: 0.25,
    }),
    "rot_blossom.particle.json": makeCustomParticle({
      identifier: "elden:rot_blossom",
      texName: "rot_petal",
      onceAmount: 6,
      lifetime: 0.95,
      size: [1.1, 1.1],
      color: [0.95, 0.28, 0.22, 0.95],
      endColor: [0.55, 0.08, 0.1, 0.0],
      speed: 0.85,
      gravity: [0, 0.4, 0],
      radius: 0.65,
    }),
    "shockwave_dust.particle.json": makeCustomParticle({
      identifier: "elden:shockwave_dust",
      texName: "shockwave_ring",
      onceAmount: 4,
      lifetime: 0.5,
      size: [2.25, 2.25],
      color: [0.92, 0.88, 0.8, 0.95],
      endColor: [0.55, 0.52, 0.48, 0.0],
      speed: 1.4,
      radius: 0.5,
    }),

    // === v3.0 新規 7 種（計31種・専用 64x64 透過 PNG 使用） ===
    "stance_break_ring.particle.json": makeCustomParticle({
      identifier: "elden:stance_break_ring",
      texName: "stance_break_ring",
      onceAmount: 4,
      lifetime: 0.55,
      size: [2.6, 2.6],
      color: [1.0, 0.88, 0.3, 1.0],
      endColor: [1.0, 0.55, 0.1, 0.0],
      speed: 0.5,
      radius: 0.3,
    }),
    "critical_strike.particle.json": makeCustomParticle({
      identifier: "elden:critical_strike",
      texName: "critical_strike",
      onceAmount: 5,
      lifetime: 0.42,
      size: [2.4, 2.4],
      color: [1.0, 0.92, 0.52, 1.0],
      endColor: [0.92, 0.18, 0.12, 0.0],
      speed: 0.8,
      radius: 0.25,
    }),
    "ghostflame_wave.particle.json": makeCustomParticle({
      identifier: "elden:ghostflame_wave",
      texName: "ghostflame_wave",
      onceAmount: 5,
      lifetime: 0.65,
      size: [1.8, 1.8],
      color: [0.78, 0.95, 1.0, 1.0],
      endColor: [0.22, 0.42, 0.62, 0.0],
      speed: 0.9,
      gravity: [0, 0.8, 0],
      radius: 0.4,
    }),
    "angel_wings_slash.particle.json": makeCustomParticle({
      identifier: "elden:angel_wings_slash",
      texName: "angel_wings_slash",
      onceAmount: 4,
      lifetime: 0.48,
      size: [2.1, 2.1],
      color: [1.0, 0.96, 0.78, 1.0],
      endColor: [0.95, 0.72, 0.2, 0.0],
      speed: 0.7,
      radius: 0.35,
    }),
    "thundercloud_dash.particle.json": makeCustomParticle({
      identifier: "elden:thundercloud_dash",
      texName: "thundercloud_dash",
      onceAmount: 5,
      lifetime: 0.45,
      size: [2.2, 2.2],
      color: [1.0, 0.35, 0.25, 1.0],
      endColor: [0.3, 0.04, 0.05, 0.0],
      speed: 1.0,
      radius: 0.45,
    }),
    "scarlet_aeonia.particle.json": makeCustomParticle({
      identifier: "elden:scarlet_aeonia",
      texName: "scarlet_aeonia",
      onceAmount: 6,
      lifetime: 0.9,
      size: [2.8, 2.8],
      color: [1.0, 0.38, 0.28, 1.0],
      endColor: [0.65, 0.08, 0.12, 0.0],
      speed: 0.9,
      gravity: [0, 0.3, 0],
      radius: 0.7,
    }),
    "earthshaker_wave.particle.json": makeCustomParticle({
      identifier: "elden:earthshaker_wave",
      texName: "earthshaker_wave",
      onceAmount: 5,
      lifetime: 0.6,
      size: [2.7, 2.7],
      color: [1.0, 0.82, 0.38, 1.0],
      endColor: [0.55, 0.35, 0.14, 0.0],
      speed: 1.5,
      radius: 0.55,
    }),

    // === v4.0 新規 6 種（計37種・専用 64x64 透過 PNG 使用） ===
    "black_flame.particle.json": makeCustomParticle({
      identifier: "elden:black_flame",
      texName: "black_flame",
      onceAmount: 5,
      lifetime: 0.55,
      size: [1.6, 1.6],
      color: [1.0, 1.0, 1.0, 1.0],
      endColor: [0.25, 0.25, 0.3, 0.0],
      speed: 0.95,
      gravity: [0, 0.9, 0],
      radius: 0.35,
    }),
    "frenzied_flame.particle.json": makeCustomParticle({
      identifier: "elden:frenzied_flame",
      texName: "frenzied_flame",
      onceAmount: 6,
      lifetime: 0.55,
      size: [1.85, 1.85],
      color: [1.0, 0.9, 0.35, 1.0],
      endColor: [0.95, 0.35, 0.05, 0.0],
      speed: 1.2,
      gravity: [0, 0.8, 0],
      radius: 0.45,
    }),
    "golden_discus.particle.json": makeCustomParticle({
      identifier: "elden:golden_discus",
      texName: "golden_discus",
      onceAmount: 3,
      lifetime: 0.35,
      size: [1.95, 1.95],
      color: [1.0, 0.95, 0.55, 1.0],
      endColor: [1.0, 0.78, 0.2, 0.0],
      speed: 0.35,
      radius: 0.2,
    }),
    "lightning_spear.particle.json": makeCustomParticle({
      identifier: "elden:lightning_spear",
      texName: "lightning_spear",
      onceAmount: 4,
      lifetime: 0.38,
      size: [1.65, 1.65],
      color: [1.0, 0.92, 0.45, 1.0],
      endColor: [0.95, 0.65, 0.1, 0.0],
      speed: 0.5,
      radius: 0.3,
    }),
    "spirit_summon.particle.json": makeCustomParticle({
      identifier: "elden:spirit_summon",
      texName: "spirit_summon",
      onceAmount: 6,
      lifetime: 0.75,
      size: [2.1, 2.1],
      color: [0.7, 0.96, 1.0, 1.0],
      endColor: [0.3, 0.68, 0.95, 0.0],
      speed: 0.7,
      gravity: [0, 0.6, 0],
      radius: 0.6,
    }),
    "rune_shatter.particle.json": makeCustomParticle({
      identifier: "elden:rune_shatter",
      texName: "rune_shatter",
      onceAmount: 6,
      lifetime: 0.65,
      size: [2.0, 2.0],
      color: [1.0, 0.92, 0.42, 1.0],
      endColor: [0.92, 0.65, 0.12, 0.0],
      speed: 1.3,
      gravity: [0, 0.7, 0],
      radius: 0.4,
    }),
  };
}
