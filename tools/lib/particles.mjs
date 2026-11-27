function makeParticle({
  identifier,
  texture = "textures/particle/particles",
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
}) {
  const emitter = onceAmount !== null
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
          material: "particles_alpha",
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
          facing_camera_mode: "lookat_xyz",
          uv: {
            texture_width: 128,
            texture_height: 128,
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

export function buildAllParticles() {
  return {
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
      size: [0.24, 0.24],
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
      size: [0.22, 0.22],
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
      size: [0.22, 0.22],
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
      size: [0.26, 0.26],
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
      size: [0.2, 0.2],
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
      size: [0.28, 0.28],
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
      size: [0.26, 0.26],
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
      size: [0.24, 0.24],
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
  };
}
