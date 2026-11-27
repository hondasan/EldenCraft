import { Canvas } from "./png.mjs";

// ==========================================
// 1. 64x64 透過パーティクル用 PNG 8種生成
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

  return out;
}

// ==========================================
// 2. パーティクル定義生成（既存11種 + 新規13種 = 計24種）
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
  };
}
