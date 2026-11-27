function box(origin, size, uv, rotation, pivot) {
  const cube = { origin, size, uv };
  if (rotation) cube.rotation = rotation;
  if (pivot) cube.pivot = pivot;
  return cube;
}

// Per-face UV ヘルパー (north/south/east/west/up/down を独立指定)
function boxPerFace(origin, size, faces, rotation, pivot) {
  const uv = {};
  for (const dir of ["north", "south", "east", "west", "up", "down"]) {
    const f = faces[dir] ?? faces.default ?? [0, 0, 16, 16];
    uv[dir] = Array.isArray(f)
      ? { uv: [f[0], f[1]], uv_size: [f[2], f[3]] }
      : { uv: f.uv, uv_size: f.uv_size };
  }
  const cube = { origin, size, uv };
  if (rotation) cube.rotation = rotation;
  if (pivot) cube.pivot = pivot;
  return cube;
}

// 128x128 武器テクスチャ用 標準 per-face UV マッピング
const BLADE_FACES = {
  north: [0, 0, 32, 64],
  south: [32, 0, 16, 64],
  east: [48, 0, 8, 64],
  west: [56, 0, 8, 64],
  up: [48, 0, 8, 16],
  down: [56, 0, 8, 16],
};

const GUARD_FACES = {
  north: [64, 0, 32, 32],
  south: [96, 0, 32, 32],
  east: [64, 32, 32, 32],
  west: [64, 32, 32, 32],
  up: [96, 32, 32, 32],
  down: [96, 32, 32, 32],
};

const GRIP_FACES = {
  north: [0, 64, 32, 64],
  south: [0, 64, 32, 64],
  east: [32, 64, 32, 64],
  west: [32, 64, 32, 64],
  up: [96, 32, 32, 32],
  down: [96, 32, 32, 32],
};

const SPECIAL_A_FACES = {
  north: [64, 64, 32, 32],
  south: [64, 64, 32, 32],
  east: [64, 96, 32, 32],
  west: [64, 96, 32, 32],
  up: [96, 96, 32, 32],
  down: [96, 96, 32, 32],
};

const SPECIAL_B_FACES = {
  north: [96, 64, 32, 32],
  south: [96, 64, 32, 32],
  east: [96, 96, 32, 32],
  west: [96, 96, 32, 32],
  up: [96, 96, 32, 32],
  down: [96, 96, 32, 32],
};

function geoWrapper(identifier, texW, texH, boundsW, boundsH, bones) {
  return {
    format_version: "1.16.0",
    "minecraft:geometry": [
      {
        description: {
          identifier,
          texture_width: texW,
          texture_height: texH,
          visible_bounds_width: boundsW,
          visible_bounds_height: boundsH,
          visible_bounds_offset: [0, boundsH * 0.45, 0],
        },
        bones,
      },
    ],
  };
}

// 2階層ボーン構成の武器ラッパー（[0,0,0] がグリップ中心）
function weaponGeoWrapper(identifier, boundsW, boundsH, cubes) {
  return geoWrapper(identifier, 128, 128, boundsW, boundsH, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
    },
    {
      name: "weapon_body",
      parent: "rightItem",
      pivot: [0, 0, 0],
      cubes,
    },
  ]);
}

// ==========================================
// 1. 武器 24種の 3D モデル (128x128 per-face UV・2階層ボーン)
// ==========================================
export function buildWeaponGeometries() {
  const models = {};

  const makeKatana = (id, length = 26, curve = true, glowEdge = false) =>
    weaponGeoWrapper(`geometry.elden_${id}`, 3, 4, [
      boxPerFace([-0.75, -5.0, -0.75], [1.5, 8.5, 1.5], GRIP_FACES),
      boxPerFace([-1.05, -6.2, -1.05], [2.1, 1.3, 2.1], GUARD_FACES),
      boxPerFace([-2.2, 3.3, -2.2], [4.4, 0.9, 4.4], GUARD_FACES),
      boxPerFace([-1.4, 4.2, -1.6], [2.8, 0.7, 3.2], GUARD_FACES),
      boxPerFace([-0.55, 4.8, -1.1], [1.1, length * 0.42, 2.0], BLADE_FACES),
      boxPerFace(
        [-0.5, 4.6 + length * 0.4, curve ? -1.45 : -1.05],
        [1.0, length * 0.44, 1.85],
        BLADE_FACES,
        curve ? [-4, 0, 0] : undefined,
        [0, 4.6 + length * 0.4, 0]
      ),
      boxPerFace(
        [-0.38, 4.6 + length * 0.82, curve ? -1.8 : -0.9],
        [0.76, 4.0, 1.35],
        glowEdge ? SPECIAL_A_FACES : BLADE_FACES,
        curve ? [-8, 0, 0] : undefined,
        [0, 4.6 + length * 0.82, 0]
      ),
      ...(glowEdge
        ? [boxPerFace([-0.25, 5.2, 0.72], [0.5, length * 0.78, 0.45], SPECIAL_A_FACES)]
        : []),
    ]);

  // 1. 名刀月隠
  models["moonveil.geo.json"] = makeKatana("moonveil", 25, true, true);

  // 2. 屍山血河
  models["rivers_of_blood.geo.json"] = weaponGeoWrapper("geometry.elden_rivers_of_blood", 3, 4, [
    boxPerFace([-0.75, -5.0, -0.75], [1.5, 8.5, 1.5], GRIP_FACES),
    boxPerFace([-1.05, -6.2, -1.05], [2.1, 1.3, 2.1], GUARD_FACES),
    boxPerFace([-2.2, 3.3, -2.2], [4.4, 1.0, 4.4], GUARD_FACES),
    boxPerFace([-0.55, 4.3, -1.1], [1.1, 12.0, 2.0], BLADE_FACES),
    boxPerFace([-0.5, 15.8, -1.5], [1.0, 12.0, 1.85], BLADE_FACES, [-4.5, 0, 0], [0, 15.8, 0]),
    boxPerFace([-0.38, 27.2, -1.9], [0.76, 4.2, 1.3], SPECIAL_A_FACES, [-8, 0, 0], [0, 27.2, 0]),
    boxPerFace([-0.25, 10.0, -1.45], [0.5, 14.0, 0.65], SPECIAL_A_FACES, [-2, 0, 0], [0, 10, 0]),
  ]);

  // 3. マレニアの義手刀
  models["hand_of_malenia.geo.json"] = weaponGeoWrapper("geometry.elden_hand_of_malenia", 3, 5, [
    boxPerFace([-0.7, -5.5, -0.7], [1.4, 9.0, 1.4], GRIP_FACES),
    boxPerFace([-1.2, -6.8, -1.2], [2.4, 1.4, 2.4], GUARD_FACES),
    boxPerFace([-1.6, 2.5, -1.6], [3.2, 2.4, 3.2], GUARD_FACES),
    boxPerFace([-2.5, 4.2, -2.1], [5.0, 0.9, 4.2], GUARD_FACES),
    boxPerFace([-0.48, 5.0, -1.0], [0.96, 13.5, 1.8], BLADE_FACES),
    boxPerFace([-0.44, 18.2, -1.3], [0.88, 13.5, 1.65], BLADE_FACES, [-3.5, 0, 0], [0, 18.2, 0]),
    boxPerFace([-0.32, 31.2, -1.7], [0.64, 4.5, 1.2], SPECIAL_A_FACES, [-7, 0, 0], [0, 31.2, 0]),
  ]);

  // 4. 暗月の大剣
  models["dark_moon_greatsword.geo.json"] = weaponGeoWrapper("geometry.elden_dark_moon_greatsword", 4, 5, [
    boxPerFace([-0.9, -6.0, -0.9], [1.8, 9.5, 1.8], GRIP_FACES),
    boxPerFace([-1.4, -7.5, -1.4], [2.8, 1.6, 2.8], GUARD_FACES),
    boxPerFace([-5.6, 3.2, -1.2], [11.2, 1.8, 2.4], GUARD_FACES),
    boxPerFace([-6.6, 4.4, -0.9], [1.8, 2.6, 1.8], GUARD_FACES, [0, 0, 18], [-5.6, 4.4, 0]),
    boxPerFace([4.8, 4.4, -0.9], [1.8, 2.6, 1.8], GUARD_FACES, [0, 0, -18], [5.6, 4.4, 0]),
    boxPerFace([-2.2, 4.8, -0.7], [4.4, 24.0, 1.4], BLADE_FACES),
    boxPerFace([-0.6, 5.0, -1.0], [1.2, 23.0, 2.0], SPECIAL_A_FACES),
    boxPerFace([-1.4, 28.8, -0.55], [2.8, 4.6, 1.1], SPECIAL_A_FACES),
    boxPerFace([-0.65, 33.4, -0.4], [1.3, 2.6, 0.8], SPECIAL_A_FACES),
  ]);

  // 5. 星砕きの大剣（per-face 重力紋章＆ギザ刃）
  models["starscourge_greatsword.geo.json"] = weaponGeoWrapper("geometry.elden_starscourge_greatsword", 5, 6, [
    boxPerFace([-1.1, -6.5, -1.1], [2.2, 10.0, 2.2], GRIP_FACES),
    boxPerFace([-1.7, -8.3, -1.7], [3.4, 1.9, 3.4], GUARD_FACES),
    boxPerFace([-6.4, 3.3, -1.6], [12.8, 2.4, 3.2], GUARD_FACES),
    boxPerFace([-7.0, 5.2, -1.2], [2.0, 2.5, 2.4], GUARD_FACES),
    boxPerFace([5.0, 5.2, -1.2], [2.0, 2.5, 2.4], GUARD_FACES),
    boxPerFace([-3.1, 5.5, -1.0], [6.2, 21.0, 2.0], BLADE_FACES),
    boxPerFace([-1.8, 10.5, -1.25], [3.6, 10.0, 2.5], SPECIAL_A_FACES),
    boxPerFace([-4.2, 9.0, -0.6], [1.3, 3.2, 1.2], BLADE_FACES, [0, 0, -25], [-3.1, 10.5, 0]),
    boxPerFace([2.9, 9.0, -0.6], [1.3, 3.2, 1.2], BLADE_FACES, [0, 0, 25], [3.1, 10.5, 0]),
    boxPerFace([-4.4, 16.5, -0.6], [1.4, 3.5, 1.2], BLADE_FACES, [0, 0, -25], [-3.1, 18.0, 0]),
    boxPerFace([3.0, 16.5, -0.6], [1.4, 3.5, 1.2], BLADE_FACES, [0, 0, 25], [3.1, 18.0, 0]),
    boxPerFace([-3.4, 26.2, -0.9], [6.8, 8.2, 1.8], BLADE_FACES, [0, 0, -6], [0, 26.2, 0]),
    boxPerFace([-1.9, 33.8, -0.7], [3.8, 4.6, 1.4], SPECIAL_A_FACES),
  ]);

  // 6. 輝石の杖
  models["glintstone_staff.geo.json"] = weaponGeoWrapper("geometry.elden_glintstone_staff", 3, 4, [
    boxPerFace([-0.75, -12.0, -0.75], [1.5, 31.5, 1.5], GRIP_FACES),
    boxPerFace([-1.2, -13.5, -1.2], [2.4, 1.8, 2.4], GUARD_FACES),
    boxPerFace([-1.6, 19.0, -1.6], [3.2, 2.2, 3.2], GUARD_FACES),
    boxPerFace([-2.8, 21.0, -0.7], [1.2, 5.2, 1.4], GUARD_FACES, [0, 0, -10], [-2.2, 21.0, 0]),
    boxPerFace([1.6, 21.0, -0.7], [1.2, 5.2, 1.4], GUARD_FACES, [0, 0, 10], [2.2, 21.0, 0]),
    boxPerFace([-0.7, 21.0, -2.8], [1.4, 4.5, 1.2], GUARD_FACES, [10, 0, 0], [0, 21.0, -2.2]),
    boxPerFace([-0.7, 21.0, 1.6], [1.4, 4.5, 1.2], GUARD_FACES, [-10, 0, 0], [0, 21.0, 2.2]),
    boxPerFace([-1.7, 21.5, -1.7], [3.4, 6.2, 3.4], SPECIAL_A_FACES, [14, 25, 0], [0, 24.5, 0]),
  ]);

  // 7. 蟻棘のレイピア
  models["antspur_rapier.geo.json"] = weaponGeoWrapper("geometry.elden_antspur_rapier", 3, 4, [
    boxPerFace([-0.6, -5.0, -0.6], [1.2, 8.2, 1.2], GRIP_FACES),
    boxPerFace([-1.1, -6.2, -1.1], [2.2, 1.3, 2.2], GUARD_FACES),
    boxPerFace([-2.4, 3.0, -2.4], [4.8, 1.5, 4.8], GUARD_FACES),
    boxPerFace([-2.9, 4.2, -2.9], [5.8, 1.2, 5.8], GUARD_FACES),
    boxPerFace([-0.45, 5.0, -0.45], [0.9, 26.0, 0.9], BLADE_FACES),
    boxPerFace([-1.2, 11.5, -0.35], [2.4, 1.1, 0.7], SPECIAL_A_FACES, [0, 0, 22], [0, 11.5, 0]),
    boxPerFace([-0.35, 18.0, -1.2], [0.7, 1.1, 2.4], SPECIAL_A_FACES, [22, 0, 0], [0, 18.0, 0]),
    boxPerFace([-1.1, 24.0, -0.35], [2.2, 1.0, 0.7], SPECIAL_A_FACES, [0, 0, -22], [0, 24.0, 0]),
  ]);

  // 8. 断胴の大鉈
  models["executioners_greataxe.geo.json"] = weaponGeoWrapper("geometry.elden_executioners_greataxe", 4, 5, [
    boxPerFace([-1.0, -8.5, -1.0], [2.0, 32.0, 2.0], GRIP_FACES),
    boxPerFace([-1.5, -10.2, -1.5], [3.0, 2.0, 3.0], GUARD_FACES),
    boxPerFace([-1.3, 14.5, -3.5], [2.6, 15.5, 7.5], BLADE_FACES),
    boxPerFace([-0.9, 13.0, -6.5], [1.8, 17.5, 3.2], BLADE_FACES),
    boxPerFace([-0.45, 12.0, -8.4], [0.9, 19.0, 2.0], SPECIAL_A_FACES),
    boxPerFace([-0.8, 22.0, 3.5], [1.6, 3.2, 2.6], GUARD_FACES),
  ]);

  // 9. 冒涜の聖剣（per-face 黄金刀身＋うねる赤い触手）
  models["blasphemous_blade.geo.json"] = weaponGeoWrapper("geometry.elden_blasphemous_blade", 4, 5, [
    boxPerFace([-0.95, -6.0, -0.95], [1.9, 9.5, 1.9], GRIP_FACES),
    boxPerFace([-1.5, -7.5, -1.5], [3.0, 1.6, 3.0], GUARD_FACES),
    boxPerFace([-4.8, 3.2, -1.3], [9.6, 2.0, 2.6], GUARD_FACES),
    boxPerFace([-2.2, 5.2, -0.8], [4.4, 24.5, 1.6], BLADE_FACES),
    boxPerFace([-1.5, 29.7, -0.6], [3.0, 4.5, 1.2], BLADE_FACES),
    boxPerFace([-2.9, 8.0, -1.3], [1.6, 6.0, 2.6], SPECIAL_A_FACES, [12, 0, -18], [-2.2, 8.0, 0]),
    boxPerFace([1.4, 12.5, -1.3], [1.6, 6.5, 2.6], SPECIAL_A_FACES, [-10, 0, 20], [2.2, 12.5, 0]),
    boxPerFace([-2.8, 17.5, -1.3], [1.6, 6.2, 2.6], SPECIAL_A_FACES, [14, 0, -22], [-2.2, 17.5, 0]),
    boxPerFace([1.3, 22.5, -1.2], [1.5, 5.8, 2.4], SPECIAL_A_FACES, [-14, 0, 18], [2.2, 22.5, 0]),
    boxPerFace([-0.8, 27.5, -1.2], [1.6, 4.5, 2.4], SPECIAL_A_FACES, [0, 15, -14], [0, 27.5, 0]),
  ]);

  // 10. 神の遺剣（per-face 二重螺旋ブレード）
  models["sacred_relic_sword.geo.json"] = weaponGeoWrapper("geometry.elden_sacred_relic_sword", 4, 5, [
    boxPerFace([-0.85, -6.0, -0.85], [1.7, 9.5, 1.7], GRIP_FACES),
    boxPerFace([-1.4, -7.5, -1.4], [2.8, 1.6, 2.8], GUARD_FACES),
    boxPerFace([-4.2, 3.2, -1.1], [8.4, 1.8, 2.2], GUARD_FACES),
    boxPerFace([-0.55, 5.0, -0.55], [1.1, 28.0, 1.1], SPECIAL_A_FACES),
    boxPerFace([-2.2, 5.2, -0.7], [1.6, 5.2, 1.4], BLADE_FACES, [0, 0, 18], [-1.4, 7.5, 0]),
    boxPerFace([0.6, 5.2, -0.7], [1.6, 5.2, 1.4], SPECIAL_B_FACES, [0, 0, -18], [1.4, 7.5, 0]),
    boxPerFace([-2.2, 10.4, -0.7], [1.6, 5.2, 1.4], SPECIAL_B_FACES, [0, 0, -18], [-1.4, 13.0, 0]),
    boxPerFace([0.6, 10.4, -0.7], [1.6, 5.2, 1.4], BLADE_FACES, [0, 0, 18], [1.4, 13.0, 0]),
    boxPerFace([-2.0, 15.6, -0.7], [1.5, 5.2, 1.4], BLADE_FACES, [0, 0, 18], [-1.2, 18.2, 0]),
    boxPerFace([0.5, 15.6, -0.7], [1.5, 5.2, 1.4], SPECIAL_B_FACES, [0, 0, -18], [1.2, 18.2, 0]),
    boxPerFace([-1.8, 20.8, -0.6], [1.4, 5.2, 1.2], SPECIAL_B_FACES, [0, 0, -18], [-1.0, 23.4, 0]),
    boxPerFace([0.4, 20.8, -0.6], [1.4, 5.2, 1.2], BLADE_FACES, [0, 0, 18], [1.0, 23.4, 0]),
    boxPerFace([-0.9, 26.2, -0.5], [1.8, 7.2, 1.0], SPECIAL_A_FACES),
  ]);

  // 11. マリケスの黒き剣（per-face 黒曜欠け刃＋運命の死ルーン）
  models["malikeths_black_blade.geo.json"] = weaponGeoWrapper("geometry.elden_malikeths_black_blade", 5, 6, [
    boxPerFace([-1.1, -6.5, -1.1], [2.2, 10.0, 2.2], GRIP_FACES),
    boxPerFace([-1.7, -8.3, -1.7], [3.4, 1.9, 3.4], GUARD_FACES),
    boxPerFace([-5.8, 3.3, -1.5], [11.6, 2.2, 3.0], GUARD_FACES),
    boxPerFace([-2.8, 5.5, -1.0], [5.6, 13.0, 2.0], BLADE_FACES),
    boxPerFace([-2.2, 18.5, -0.95], [4.8, 9.0, 1.9], BLADE_FACES),
    boxPerFace([-2.9, 27.5, -0.9], [5.0, 6.5, 1.8], BLADE_FACES, [0, 0, -6], [0, 27.5, 0]),
    boxPerFace([-0.8, 6.5, -1.2], [1.6, 25.0, 2.4], SPECIAL_A_FACES),
    boxPerFace([-1.2, 33.5, -0.6], [2.4, 4.2, 1.2], SPECIAL_A_FACES),
  ]);

  // 12. モーグウィンの聖槍
  models["mohgwyns_sacred_spear.geo.json"] = weaponGeoWrapper("geometry.elden_mohgwyns_sacred_spear", 4, 5, [
    boxPerFace([-0.85, -14.0, -0.85], [1.7, 32.0, 1.7], GRIP_FACES),
    boxPerFace([-1.4, -15.6, -1.4], [2.8, 1.8, 2.8], GUARD_FACES),
    boxPerFace([-4.2, 17.5, -1.2], [8.4, 2.0, 2.4], GUARD_FACES),
    boxPerFace([-0.9, 19.5, -0.9], [1.8, 16.5, 1.8], BLADE_FACES),
    boxPerFace([-0.5, 36.0, -0.5], [1.0, 4.0, 1.0], SPECIAL_A_FACES),
    boxPerFace([-3.9, 19.2, -0.7], [1.3, 11.5, 1.4], SPECIAL_A_FACES, [0, 0, -14], [-3.2, 19.2, 0]),
    boxPerFace([2.6, 19.2, -0.7], [1.3, 11.5, 1.4], SPECIAL_A_FACES, [0, 0, 14], [3.2, 19.2, 0]),
  ]);

  // 13. グランサクスの雷
  models["bolt_of_gransax.geo.json"] = weaponGeoWrapper("geometry.elden_bolt_of_gransax", 4, 6, [
    boxPerFace([-0.85, -14.0, -0.85], [1.7, 29.0, 1.7], GRIP_FACES),
    boxPerFace([-1.4, -15.6, -1.4], [2.8, 1.8, 2.8], GUARD_FACES),
    boxPerFace([-4.8, 14.5, -1.1], [9.6, 2.0, 2.2], GUARD_FACES),
    boxPerFace([-5.6, 16.0, -0.8], [1.8, 5.0, 1.6], GUARD_FACES, [0, 0, -22], [-4.8, 16.0, 0]),
    boxPerFace([3.8, 16.0, -0.8], [1.8, 5.0, 1.6], GUARD_FACES, [0, 0, 22], [4.8, 16.0, 0]),
    boxPerFace([-1.2, 16.5, -0.8], [2.2, 5.5, 1.6], SPECIAL_A_FACES, [0, 0, 16], [0, 16.5, 0]),
    boxPerFace([-0.6, 21.5, -0.75], [2.0, 5.5, 1.5], SPECIAL_A_FACES, [0, 0, -22], [0.8, 21.5, 0]),
    boxPerFace([-1.4, 26.5, -0.7], [1.8, 5.5, 1.4], SPECIAL_A_FACES, [0, 0, 18], [-0.8, 26.5, 0]),
    boxPerFace([-0.5, 31.5, -0.55], [1.2, 5.5, 1.1], SPECIAL_A_FACES, [0, 0, -10], [0, 31.5, 0]),
  ]);

  // 14. 夜と炎の剣（per-face 青と赤の二色表現）
  models["sword_of_night_and_flame.geo.json"] = weaponGeoWrapper("geometry.elden_sword_of_night_and_flame", 3, 4, [
    boxPerFace([-0.8, -5.5, -0.8], [1.6, 9.0, 1.6], GRIP_FACES),
    boxPerFace([-1.3, -6.9, -1.3], [2.6, 1.5, 2.6], GUARD_FACES),
    boxPerFace([-4.5, 3.2, -1.1], [9.0, 1.6, 2.2], GUARD_FACES),
    boxPerFace([-3.6, 3.4, -1.4], [1.6, 1.6, 2.8], SPECIAL_A_FACES),
    boxPerFace([2.0, 3.4, -1.4], [1.6, 1.6, 2.8], SPECIAL_B_FACES),
    boxPerFace([-1.3, 4.8, -0.6], [2.6, 22.0, 1.2], BLADE_FACES),
    boxPerFace([-1.65, 5.5, -0.45], [0.6, 19.0, 0.9], SPECIAL_A_FACES),
    boxPerFace([1.05, 5.5, -0.45], [0.6, 19.0, 0.9], SPECIAL_B_FACES),
    boxPerFace([-0.8, 26.8, -0.45], [1.6, 3.8, 0.9], BLADE_FACES),
  ]);

  // 15. エレオノーラの双薙刀
  models["eleonoras_poleblade.geo.json"] = weaponGeoWrapper("geometry.elden_eleonoras_poleblade", 3, 5, [
    boxPerFace([-0.75, -11.0, -0.75], [1.5, 22.0, 1.5], GRIP_FACES),
    boxPerFace([-1.2, -1.5, -1.2], [2.4, 3.0, 2.4], GUARD_FACES),
    boxPerFace([-1.8, 10.5, -1.2], [3.6, 1.2, 2.4], GUARD_FACES),
    boxPerFace([-1.8, -11.7, -1.2], [3.6, 1.2, 2.4], GUARD_FACES),
    boxPerFace([-0.5, 11.7, -1.2], [1.0, 10.5, 2.3], BLADE_FACES),
    boxPerFace([-0.4, 22.0, -1.6], [0.8, 6.5, 1.8], SPECIAL_A_FACES, [-10, 0, 0], [0, 22.0, 0]),
    boxPerFace([-0.5, -22.2, -1.1], [1.0, 10.5, 2.3], BLADE_FACES),
    boxPerFace([-0.4, -28.5, -0.2], [0.8, 6.5, 1.8], SPECIAL_A_FACES, [-10, 0, 0], [0, -22.2, 0]),
  ]);

  // 16. 猟犬の長牙
  models["bloodhounds_fang.geo.json"] = weaponGeoWrapper("geometry.elden_bloodhounds_fang", 4, 5, [
    boxPerFace([-0.9, -6.0, -0.9], [1.8, 9.5, 1.8], GRIP_FACES),
    boxPerFace([-1.4, -7.5, -1.4], [2.8, 1.6, 2.8], GUARD_FACES),
    boxPerFace([-3.6, 3.3, -1.2], [7.2, 1.6, 2.4], GUARD_FACES),
    boxPerFace([-0.7, 4.8, -1.8], [1.4, 11.0, 3.4], BLADE_FACES),
    boxPerFace([-0.65, 15.4, -2.6], [1.3, 10.5, 3.2], BLADE_FACES, [-10, 0, 0], [0, 15.4, 0]),
    boxPerFace([-0.5, 19.0, 0.8], [1.0, 3.2, 1.8], SPECIAL_A_FACES, [15, 0, 0], [0, 19.0, 0.8]),
    boxPerFace([-0.55, 25.0, -4.4], [1.1, 6.0, 2.8], BLADE_FACES, [-24, 0, 0], [0, 25.0, -2.5]),
  ]);

  // === v3.0 新規 8 武器 ===
  // 17. 黄金のハルバード
  models["golden_halberd.geo.json"] = weaponGeoWrapper("geometry.elden_golden_halberd", 4, 5, [
    boxPerFace([-0.85, -14.0, -0.85], [1.7, 33.0, 1.7], GRIP_FACES),
    boxPerFace([-1.4, -15.6, -1.4], [2.8, 1.8, 2.8], GUARD_FACES),
    boxPerFace([-1.5, 18.0, -1.5], [3.0, 2.8, 3.0], GUARD_FACES),
    // 槍穂先
    boxPerFace([-0.9, 20.8, -0.9], [1.8, 10.0, 1.8], SPECIAL_A_FACES),
    boxPerFace([-0.5, 30.8, -0.5], [1.0, 4.5, 1.0], SPECIAL_A_FACES),
    // 三日月黄金斧刃（右）＆背棘（左）
    boxPerFace([1.5, 16.5, -0.7], [5.8, 9.5, 1.4], BLADE_FACES),
    boxPerFace([6.8, 15.0, -0.45], [2.4, 12.5, 0.9], SPECIAL_A_FACES),
    boxPerFace([-3.8, 19.2, -0.6], [2.4, 2.5, 1.2], GUARD_FACES),
  ]);

  // 18. ゴッドフレイの王斧（巨大両刃王斧・片側欠け）
  models["axe_of_godfrey.geo.json"] = weaponGeoWrapper("geometry.elden_axe_of_godfrey", 5, 6, [
    boxPerFace([-1.1, -13.0, -1.1], [2.2, 35.0, 2.2], GRIP_FACES),
    boxPerFace([-1.7, -14.8, -1.7], [3.4, 2.0, 3.4], GUARD_FACES),
    boxPerFace([-2.2, 16.5, -2.0], [4.4, 6.0, 4.0], GUARD_FACES),
    // 右大刃（完品）
    boxPerFace([2.0, 13.0, -0.8], [7.5, 14.0, 1.6], BLADE_FACES),
    boxPerFace([9.2, 11.5, -0.45], [2.4, 17.0, 0.9], SPECIAL_A_FACES),
    // 左大刃（欠け表現）
    boxPerFace([-7.5, 13.0, -0.8], [5.5, 10.0, 1.6], BLADE_FACES),
    boxPerFace([-9.2, 12.0, -0.45], [2.0, 7.0, 0.9], SPECIAL_A_FACES),
    // 頂部槍穂
    boxPerFace([-1.1, 22.5, -1.1], [2.2, 7.0, 2.2], SPECIAL_A_FACES),
  ]);

  // 19. 竜王の岩剣（螺旋岩鱗重刺剣＋紅雷）
  models["dragon_kings_cragblade.geo.json"] = weaponGeoWrapper("geometry.elden_dragon_kings_cragblade", 4, 5, [
    boxPerFace([-0.8, -6.0, -0.8], [1.6, 9.5, 1.6], GRIP_FACES),
    boxPerFace([-1.4, -7.4, -1.4], [2.8, 1.5, 2.8], GUARD_FACES),
    boxPerFace([-3.8, 3.2, -1.8], [7.6, 2.2, 3.6], GUARD_FACES),
    // 岩鱗螺旋重刺刃
    boxPerFace([-1.4, 5.4, -1.4], [2.8, 9.0, 2.8], BLADE_FACES, [0, 15, 0], [0, 5.4, 0]),
    boxPerFace([-1.2, 14.2, -1.2], [2.4, 9.0, 2.4], BLADE_FACES, [0, -18, 0], [0, 14.2, 0]),
    boxPerFace([-0.9, 23.0, -0.9], [1.8, 8.5, 1.8], SPECIAL_A_FACES, [0, 20, 0], [0, 23.0, 0]),
    boxPerFace([-0.55, 31.4, -0.55], [1.1, 4.8, 1.1], SPECIAL_A_FACES),
  ]);

  // 20. グレートソード（巨大無骨黒鉄大剣）
  models["greatsword.geo.json"] = weaponGeoWrapper("geometry.elden_greatsword", 5, 6, [
    boxPerFace([-1.1, -7.5, -1.1], [2.2, 11.0, 2.2], GRIP_FACES),
    boxPerFace([-1.8, -9.3, -1.8], [3.6, 2.0, 3.6], GUARD_FACES),
    boxPerFace([-5.2, 3.2, -1.5], [10.4, 2.0, 3.0], GUARD_FACES),
    // 巨大鉄塊刀身
    boxPerFace([-3.2, 5.2, -0.9], [6.4, 27.5, 1.8], BLADE_FACES),
    boxPerFace([-1.2, 5.4, -1.15], [2.4, 26.5, 2.3], GUARD_FACES),
    boxPerFace([-2.2, 32.7, -0.7], [4.4, 4.5, 1.4], BLADE_FACES),
    boxPerFace([-1.1, 37.2, -0.5], [2.2, 3.2, 1.0], BLADE_FACES),
  ]);

  // 21. 慈悲の短剣（細身黄金鍔の致命短剣）
  models["misericorde.geo.json"] = weaponGeoWrapper("geometry.elden_misericorde", 2, 3, [
    boxPerFace([-0.55, -4.5, -0.55], [1.1, 7.5, 1.1], GRIP_FACES),
    boxPerFace([-0.95, -5.7, -0.95], [1.9, 1.3, 1.9], GUARD_FACES),
    boxPerFace([-3.2, 3.0, -0.8], [6.4, 1.1, 1.6], GUARD_FACES),
    boxPerFace([-0.65, 4.1, -0.45], [1.3, 14.5, 0.9], BLADE_FACES),
    boxPerFace([-0.38, 18.6, -0.35], [0.76, 4.8, 0.7], SPECIAL_A_FACES),
  ]);

  // 22. 死かき棒（鉤状鳥嘴フック＋青白霊炎）
  models["deaths_poker.geo.json"] = weaponGeoWrapper("geometry.elden_deaths_poker", 4, 5, [
    boxPerFace([-0.8, -8.0, -0.8], [1.6, 28.0, 1.6], GRIP_FACES),
    boxPerFace([-1.3, -9.4, -1.3], [2.6, 1.5, 2.6], GUARD_FACES),
    // 鉤状鳥嘴フック
    boxPerFace([-1.4, 19.5, -1.4], [2.8, 6.5, 2.8], BLADE_FACES),
    boxPerFace([-1.2, 24.5, -4.8], [2.4, 2.5, 5.0], BLADE_FACES, [22, 0, 0], [0, 24.5, -1.0]),
    boxPerFace([1.2, 21.0, -1.0], [3.8, 2.0, 2.0], BLADE_FACES, [0, 0, -25], [1.2, 21.0, 0]),
    // 青白い霊炎コア
    boxPerFace([-1.2, 22.0, -3.2], [2.4, 2.8, 2.8], SPECIAL_A_FACES),
  ]);

  // 23. 翼の鎌（白翼装飾＋三日月大鎌）
  models["winged_scythe.geo.json"] = weaponGeoWrapper("geometry.elden_winged_scythe", 4, 5, [
    boxPerFace([-0.8, -13.0, -0.8], [1.6, 33.0, 1.6], GRIP_FACES),
    boxPerFace([-1.3, -14.5, -1.3], [2.6, 1.6, 2.6], GUARD_FACES),
    boxPerFace([-1.6, 18.5, -1.6], [3.2, 3.0, 3.2], GUARD_FACES),
    // 白翼装飾（背面）
    boxPerFace([-0.6, 17.0, 1.6], [1.2, 7.5, 6.5], SPECIAL_A_FACES, [-18, 0, 0], [0, 20.0, 1.6]),
    // 三日月大鎌刃（前方へ大きく湾曲）
    boxPerFace([-0.6, 19.5, -9.5], [1.2, 4.2, 9.5], BLADE_FACES, [8, 0, 0], [0, 21.0, 0]),
    boxPerFace([-0.45, 16.0, -16.5], [0.9, 4.5, 8.0], BLADE_FACES, [32, 0, 0], [0, 19.5, -9.5]),
    boxPerFace([-0.35, 11.5, -20.5], [0.7, 3.8, 5.5], SPECIAL_B_FACES, [52, 0, 0], [0, 16.0, -16.5]),
  ]);

  // 24. 遺跡の大剣（崩壊神殿石片＋紫重力ルーン）
  models["ruins_greatsword.geo.json"] = weaponGeoWrapper("geometry.elden_ruins_greatsword", 5, 6, [
    boxPerFace([-1.1, -7.0, -1.1], [2.2, 10.5, 2.2], GRIP_FACES),
    boxPerFace([-1.7, -8.8, -1.7], [3.4, 1.9, 3.4], GUARD_FACES),
    boxPerFace([-5.5, 3.2, -1.6], [11.0, 2.4, 3.2], GUARD_FACES),
    // 無骨な崩壊岩盤ブレード（段差岩塊）
    boxPerFace([-3.4, 5.5, -1.3], [6.8, 12.0, 2.6], BLADE_FACES),
    boxPerFace([-3.0, 17.5, -1.2], [6.0, 10.5, 2.4], BLADE_FACES, [0, 0, 3], [0, 17.5, 0]),
    boxPerFace([-2.4, 28.0, -1.0], [4.8, 7.5, 2.0], BLADE_FACES, [0, 0, -4], [0, 28.0, 0]),
    // 紫重力亀裂コア
    boxPerFace([-1.2, 8.0, -1.45], [2.4, 24.0, 2.9], SPECIAL_A_FACES),
  ]);

  // === v4.0 新規 9 武器 ===
  // 25. 黄金律の聖印（手に宿る黄金交差輪・三角形の聖印）
  models["golden_order_seal.geo.json"] = weaponGeoWrapper("geometry.elden_golden_order_seal", 2, 2, [
    boxPerFace([-0.6, -2.0, -0.6], [1.2, 4.0, 1.2], GRIP_FACES),
    boxPerFace([-3.2, 2.0, -0.45], [6.4, 1.1, 0.9], GUARD_FACES),
    boxPerFace([-3.2, 7.3, -0.45], [6.4, 1.1, 0.9], GUARD_FACES),
    boxPerFace([-3.2, 2.8, -0.45], [1.1, 4.8, 0.9], GUARD_FACES),
    boxPerFace([2.1, 2.8, -0.45], [1.1, 4.8, 0.9], GUARD_FACES),
    boxPerFace([-1.8, 3.2, -0.55], [3.6, 4.0, 1.1], SPECIAL_A_FACES, [0, 0, 45], [0, 5.2, 0]),
  ]);

  // 26. 巨人の砕き（超巨大石鉄槌）
  models["giant_crusher.geo.json"] = weaponGeoWrapper("geometry.elden_giant_crusher", 5, 6, [
    boxPerFace([-1.2, -10.0, -1.2], [2.4, 34.0, 2.4], GRIP_FACES),
    boxPerFace([-1.8, -11.8, -1.8], [3.6, 2.0, 3.6], GUARD_FACES),
    boxPerFace([-6.2, 20.0, -7.2], [12.4, 13.0, 14.4], BLADE_FACES),
    boxPerFace([-6.8, 21.5, -5.8], [13.6, 10.0, 11.6], GUARD_FACES),
    boxPerFace([-2.2, 33.0, -2.2], [4.4, 2.8, 4.4], SPECIAL_A_FACES),
  ]);

  // 27. 黒き刃（波打つ暗殺者の黒黄金短剣）
  models["black_knife.geo.json"] = weaponGeoWrapper("geometry.elden_black_knife", 2, 3, [
    boxPerFace([-0.55, -4.5, -0.55], [1.1, 7.5, 1.1], GRIP_FACES),
    boxPerFace([-0.95, -5.7, -0.95], [1.9, 1.3, 1.9], GUARD_FACES),
    boxPerFace([-2.6, 3.0, -0.9], [5.2, 1.2, 1.8], GUARD_FACES),
    boxPerFace([-0.55, 4.2, -0.8], [1.1, 8.0, 1.5], BLADE_FACES, [-4, 0, 0], [0, 4.2, 0]),
    boxPerFace([-0.48, 12.0, -1.2], [0.96, 6.5, 1.35], SPECIAL_A_FACES, [6, 0, 0], [0, 12.0, 0]),
    boxPerFace([-0.35, 18.2, -0.6], [0.7, 3.8, 1.0], SPECIAL_A_FACES, [-10, 0, 0], [0, 18.2, 0]),
  ]);

  // 28. マリカの槌（黄金亀裂が走る石槌）
  models["marikas_hammer.geo.json"] = weaponGeoWrapper("geometry.elden_marikas_hammer", 4, 5, [
    boxPerFace([-0.95, -9.0, -0.95], [1.9, 29.0, 1.9], GRIP_FACES),
    boxPerFace([-1.5, -10.5, -1.5], [3.0, 1.7, 3.0], GUARD_FACES),
    boxPerFace([-4.0, 19.0, -5.2], [8.0, 9.5, 10.4], BLADE_FACES),
    boxPerFace([-4.3, 21.0, -3.5], [8.6, 5.5, 7.0], SPECIAL_A_FACES),
    boxPerFace([-1.6, 28.5, -1.6], [3.2, 2.2, 3.2], GUARD_FACES),
  ]);

  // 29. 王家のグレートソード（半狼ブライヴの装飾特大剣）
  models["royal_greatsword.geo.json"] = weaponGeoWrapper("geometry.elden_royal_greatsword", 5, 6, [
    boxPerFace([-1.0, -7.0, -1.0], [2.0, 10.5, 2.0], GRIP_FACES),
    boxPerFace([-1.6, -8.8, -1.6], [3.2, 1.9, 3.2], GUARD_FACES),
    boxPerFace([-6.2, 3.2, -1.4], [12.4, 2.2, 2.8], GUARD_FACES),
    boxPerFace([-7.0, 4.8, -1.0], [2.0, 3.0, 2.0], GUARD_FACES, [0, 0, 16], [-6.2, 4.8, 0]),
    boxPerFace([5.0, 4.8, -1.0], [2.0, 3.0, 2.0], GUARD_FACES, [0, 0, -16], [6.2, 4.8, 0]),
    boxPerFace([-2.6, 5.4, -0.8], [5.2, 26.5, 1.6], BLADE_FACES),
    boxPerFace([-0.9, 6.0, -1.05], [1.8, 24.5, 2.1], SPECIAL_A_FACES),
    boxPerFace([-1.6, 31.9, -0.6], [3.2, 4.8, 1.2], SPECIAL_A_FACES),
  ]);

  // 30. 長牙（異様な長さの極長刀）
  models["nagakiba.geo.json"] = makeKatana("nagakiba", 36, true, false);

  // 31. ヴァイクの戦槍（狂い火に焼かれた戦槍）
  models["vykes_war_spear.geo.json"] = weaponGeoWrapper("geometry.elden_vykes_war_spear", 4, 5, [
    boxPerFace([-0.8, -13.0, -0.8], [1.6, 32.0, 1.6], GRIP_FACES),
    boxPerFace([-1.3, -14.5, -1.3], [2.6, 1.6, 2.6], GUARD_FACES),
    boxPerFace([-3.6, 18.0, -1.2], [7.2, 1.8, 2.4], GUARD_FACES),
    boxPerFace([-0.85, 19.8, -0.85], [1.7, 13.5, 1.7], BLADE_FACES),
    boxPerFace([-2.4, 20.2, -0.6], [1.2, 5.8, 1.2], SPECIAL_A_FACES, [0, 0, -18], [-1.6, 20.2, 0]),
    boxPerFace([1.2, 20.2, -0.6], [1.2, 5.8, 1.2], SPECIAL_A_FACES, [0, 0, 18], [1.6, 20.2, 0]),
    boxPerFace([-0.5, 33.3, -0.5], [1.0, 4.5, 1.0], SPECIAL_A_FACES),
  ]);

  // 32. 巨人の赤髪（炎を纏う編まれた紅鞭）
  models["giants_red_braid.geo.json"] = weaponGeoWrapper("geometry.elden_giants_red_braid", 4, 5, [
    boxPerFace([-0.85, -5.0, -0.85], [1.7, 9.0, 1.7], GRIP_FACES),
    boxPerFace([-1.4, -6.3, -1.4], [2.8, 1.4, 2.8], GUARD_FACES),
    boxPerFace([-1.8, 3.6, -1.8], [3.6, 1.6, 3.6], GUARD_FACES),
    boxPerFace([-0.9, 5.0, -0.9], [1.8, 8.5, 1.8], BLADE_FACES, [-12, 0, 0], [0, 5.0, 0]),
    boxPerFace([-0.8, 13.0, -2.5], [1.6, 8.5, 1.6], SPECIAL_A_FACES, [-26, 0, 10], [0, 13.0, -2.5]),
    boxPerFace([0.2, 20.2, -6.2], [1.4, 8.0, 1.4], BLADE_FACES, [-42, 0, -14], [0.8, 20.2, -6.2]),
    boxPerFace([-0.4, 25.8, -11.5], [1.1, 6.0, 1.1], SPECIAL_A_FACES, [-58, 0, 0], [0, 25.8, -11.5]),
  ]);

  // 33. カーリアの王笏（最高峰の満月王笏）
  models["carian_regal_scepter.geo.json"] = weaponGeoWrapper("geometry.elden_carian_regal_scepter", 3, 5, [
    boxPerFace([-0.75, -13.0, -0.75], [1.5, 33.0, 1.5], GRIP_FACES),
    boxPerFace([-1.25, -14.5, -1.25], [2.5, 1.8, 2.5], GUARD_FACES),
    boxPerFace([-3.6, 19.5, -1.4], [7.2, 2.0, 2.8], GUARD_FACES),
    boxPerFace([-4.2, 21.5, -0.9], [1.5, 7.0, 1.8], GUARD_FACES),
    boxPerFace([2.7, 21.5, -0.9], [1.5, 7.0, 1.8], GUARD_FACES),
    boxPerFace([-3.2, 28.0, -0.9], [6.4, 1.4, 1.8], GUARD_FACES),
    boxPerFace([-2.0, 22.8, -2.0], [4.0, 4.4, 4.0], SPECIAL_A_FACES, [15, 30, 0], [0, 25.0, 0]),
    boxPerFace([-0.7, 29.4, -0.7], [1.4, 3.2, 1.4], GUARD_FACES),
  ]);

  return models;
}

// ==========================================
// 2. カスタム 3D 兜モデル 6種 (64x64 テクスチャ)
// ==========================================
export function buildArmorGeometries() {
  const makeHelmet = (setId, extraCubes) =>
    geoWrapper(`geometry.elden_${setId}_helmet`, 64, 64, 2, 2, [
      {
        name: "head",
        pivot: [0, 24, 0],
        cubes: [box([-4.5, 23.8, -4.5], [9, 9, 9], [0, 0]), ...extraCubes],
      },
    ]);

  return {
    "raging_wolf_helmet.geo.json": makeHelmet("raging_wolf", [
      box([-1.4, 32.5, -4.8], [2.8, 2.0, 7.0], [36, 0]),
      box([-3.6, 28.0, 4.0], [7.2, 4.5, 4.5], [0, 32], [-18, 0, 0], [0, 30, 4.2]),
      box([-3.2, 23.5, 5.2], [6.4, 5.5, 3.5], [0, 32], [-26, 0, 0], [0, 26, 5.2]),
    ]),
    "radahn_helmet.geo.json": makeHelmet("radahn", [
      box([-8.5, 29.0, -1.5], [4.2, 2.4, 2.4], [36, 0], [0, 0, 22], [-4.5, 30, 0]),
      box([4.3, 29.0, -1.5], [4.2, 2.4, 2.4], [36, 0], [0, 0, -22], [4.5, 30, 0]),
      box([-10.2, 31.2, -1.2], [2.0, 4.2, 2.0], [36, 0], [0, 0, -10], [-9.2, 31.2, 0]),
      box([8.2, 31.2, -1.2], [2.0, 4.2, 2.0], [36, 0], [0, 0, 10], [9.2, 31.2, 0]),
      box([-1.8, 32.5, -2.5], [3.6, 4.2, 8.5], [0, 32], [-12, 0, 0], [0, 33, 0]),
      box([-2.4, 27.0, 4.8], [4.8, 7.5, 4.0], [0, 32], [-20, 0, 0], [0, 31, 4.8]),
    ]),
    "malenia_helmet.geo.json": makeHelmet("malenia", [
      box([-9.0, 28.5, -0.5], [4.8, 2.6, 1.2], [36, 0], [0, -15, 25], [-4.5, 29.5, 0]),
      box([-11.5, 30.8, 0.5], [5.0, 2.2, 1.0], [36, 0], [0, -18, 34], [-8.0, 31.0, 0.5]),
      box([4.2, 28.5, -0.5], [4.8, 2.6, 1.2], [36, 0], [0, 15, -25], [4.5, 29.5, 0]),
      box([6.5, 30.8, 0.5], [5.0, 2.2, 1.0], [36, 0], [0, 18, -34], [8.0, 31.0, 0.5]),
      box([-3.0, 23.0, 4.5], [6.0, 6.0, 2.2], [32, 32], [-14, 0, 0], [0, 28, 4.5]),
    ]),
    "maliketh_armor_helmet.geo.json": makeHelmet("maliketh_armor", [
      box([-2.8, 24.5, -7.8], [5.6, 4.0, 3.6], [36, 0]),
      box([-4.2, 32.5, -1.0], [2.0, 4.5, 2.4], [36, 14], [0, 0, -14], [-3.5, 32.5, 0]),
      box([2.2, 32.5, -1.0], [2.0, 4.5, 2.4], [36, 14], [0, 0, 14], [3.5, 32.5, 0]),
      box([-3.5, 25.0, 4.2], [7.0, 7.5, 3.5], [0, 32], [-18, 0, 0], [0, 30, 4.2]),
    ]),
    "snow_witch_helmet.geo.json": makeHelmet("snow_witch", [
      box([-8.5, 30.8, -8.5], [17.0, 1.2, 17.0], [0, 32]),
      box([-4.2, 32.0, -4.2], [8.4, 4.5, 8.4], [32, 32], [6, 0, -5], [0, 32.0, 0]),
      box([-3.0, 36.0, -2.5], [6.0, 4.5, 6.0], [32, 32], [14, 0, -12], [0, 36.0, 0]),
      box([-1.8, 39.8, -0.8], [3.6, 4.2, 3.6], [36, 0], [24, 0, -18], [0, 39.8, 0]),
    ]),
    "crucible_helmet.geo.json": makeHelmet("crucible", [
      box([-1.0, 32.5, -4.8], [2.0, 4.5, 9.6], [36, 0]),
      box([-6.8, 30.5, -1.5], [2.6, 5.2, 2.6], [36, 14], [10, 0, -24], [-4.5, 30.5, 0]),
      box([4.2, 30.5, -1.5], [2.6, 5.2, 2.6], [36, 14], [10, 0, 24], [4.5, 30.5, 0]),
    ]),
    // === v4.0 カスタム 3D 兜 5種 ===
    "blaidd_helmet.geo.json": makeHelmet("blaidd", [
      // 狼の顎・マズル＆尖った狼耳＆毛皮襟
      box([-2.8, 24.0, -7.8], [5.6, 4.2, 3.8], [36, 0]),
      box([-4.2, 32.4, -1.0], [2.0, 4.8, 2.2], [36, 14], [-8, 0, -14], [-3.4, 32.4, 0]),
      box([2.2, 32.4, -1.0], [2.0, 4.8, 2.2], [36, 14], [-8, 0, 14], [3.4, 32.4, 0]),
      box([-4.0, 24.5, 4.0], [8.0, 7.5, 3.8], [0, 32], [-18, 0, 0], [0, 29, 4.0]),
    ]),
    "tree_sentinel_armor_helmet.geo.json": makeHelmet("tree_sentinel_armor", [
      // 黄金樹兜クレスト＆白い馬毛飾り
      box([-1.4, 32.6, -5.0], [2.8, 4.2, 9.5], [36, 0]),
      box([-2.2, 26.5, 4.2], [4.4, 9.0, 4.5], [0, 32], [-22, 0, 0], [0, 32, 4.2]),
    ]),
    "white_mask_helmet.geo.json": makeHelmet("white_mask", [
      // 蒼白の仮面フロント＆黒頭巾フード
      box([-4.2, 24.2, -5.2], [8.4, 8.4, 1.4], [0, 0]),
      box([-4.8, 24.0, 2.5], [9.6, 9.0, 3.2], [32, 32]),
    ]),
    "black_knife_armor_helmet.geo.json": makeHelmet("black_knife_armor", [
      // 暗殺者の尖りフード＆青銀の半透明ベール
      box([-4.8, 31.8, -4.8], [9.6, 2.5, 9.6], [32, 32]),
      box([-3.6, 33.8, -2.0], [7.2, 3.2, 7.5], [36, 0], [-14, 0, 0], [0, 34, 0]),
      box([-4.2, 24.0, 4.2], [8.4, 8.0, 2.4], [0, 32], [-16, 0, 0], [0, 30, 4.2]),
    ]),
    "bull_goat_helmet.geo.json": makeHelmet("bull_goat", [
      // 巨大な左右の湾曲大角
      box([-9.2, 28.5, -2.5], [5.0, 2.6, 2.6], [36, 0], [0, 16, 16], [-4.5, 29.5, 0]),
      box([-10.5, 30.2, -5.5], [2.6, 2.4, 4.8], [36, 14], [18, -24, 0], [-9.2, 30.2, -2.5]),
      box([4.2, 28.5, -2.5], [5.0, 2.6, 2.6], [36, 0], [0, -16, -16], [4.5, 29.5, 0]),
      box([7.9, 30.2, -5.5], [2.6, 2.4, 4.8], [36, 14], [18, 24, 0], [9.2, 30.2, -2.5]),
    ]),
  };
}

// ==========================================
// 3. 雑魚 9種 (128x128) & ボス 9体 (256x256) & 落とし物
// ==========================================
export function buildEntityGeometries() {
  const models = {};

  const makeMinion = (id, opts = {}) => {
    const headSize = opts.largeHead ? 9.5 : 8;
    const headOriginX = -headSize / 2;
    const headY = opts.shortBody ? 20 : 24;
    const bodyY = opts.shortBody ? 10 : 12;
    const bodyH = opts.shortBody ? 10 : 12;
    const armPivotY = opts.shortBody ? 19 : 22;
    const legH = opts.shortBody ? 10 : 12;

    const bones = [
      {
        name: "body",
        pivot: [0, bodyY, 0],
        cubes: [
          box([-4.5, bodyY, -2.5], [9, bodyH, 5], [0, 0]),
          ...(opts.noCloak
            ? []
            : [
                box([-5.2, 5, 2.6], [10.4, 18, 1.3], [0, 32], [8, 0, 0], [0, headY, 2.6]),
                box([-4.2, 3, 3.2], [8.4, 14, 1.0], [0, 32], [12, 0, 0], [0, headY, 3.2]),
              ]),
          ...(opts.robeSkirt ? [box([-5.0, 2, -3.2], [10.0, 10, 6.4], [0, 32])] : []),
        ],
      },
      {
        name: "head",
        parent: "body",
        pivot: [0, headY, 0],
        cubes: [
          box([headOriginX, headY, headOriginX], [headSize, headSize, headSize], [48, 0]),
          ...(opts.crest ? [box([-1.1, headY + headSize, -3.5], [2.2, 4.5, 7.5], [96, 0])] : []),
          ...(opts.axeCrest
            ? [
                box([-1.0, headY + headSize, -4.8], [2.0, 5.5, 9.6], [96, 0]),
                box([-6.0, headY + 5, -1.2], [2.2, 5.2, 2.2], [96, 0], [0, 0, -25], [-4.5, headY + 5, 0]),
                box([3.8, headY + 5, -1.2], [2.2, 5.2, 2.2], [96, 0], [0, 0, 25], [4.5, headY + 5, 0]),
              ]
            : []),
          ...(opts.horns
            ? [
                box([-5.5, headY + 6, -1.2], [2.2, 6.0, 2.2], [96, 0], [10, 0, -22], [-4, headY + 6, 0]),
                box([3.3, headY + 6, -1.2], [2.2, 6.0, 2.2], [96, 0], [10, 0, 22], [4, headY + 6, 0]),
              ]
            : []),
          ...(opts.hood ? [box([-4.6, headY - 0.5, -4.6], [9.2, 9.2, 9.2], [96, 0])] : []),
        ],
      },
      {
        name: "rightArm",
        parent: "body",
        pivot: [-6, armPivotY, 0],
        cubes: [
          box([-8.5, bodyY, -2], [4, bodyH, 4], [48, 32]),
          box([-9.2, armPivotY - 2, -2.8], [5.2, 4.5, 5.6], [48, 32]),
          ...(opts.weaponType === "spear"
            ? [
                box([-7.2, 10, -24], [1.4, 1.4, 34], [0, 64]),
                box([-7.6, 9.5, -29], [2.2, 2.4, 6], [64, 64]),
              ]
            : opts.weaponType === "staff"
              ? [
                  box([-7.2, 10, -22], [1.5, 1.5, 28], [0, 64]),
                  box([-8.2, 9.2, -25], [3.4, 3.4, 3.8], [64, 64]),
                ]
              : opts.weaponType === "dagger"
                ? [box([-7.2, 10.5, -14], [1.1, 1.8, 16], [0, 64])]
                : opts.weaponType === "club"
                  ? [box([-7.6, 10, -13], [2.2, 2.4, 16], [0, 64])]
                  : [box([-7.5, 10, -18], [1.8, 2.6, 24], [0, 64])]),
        ],
      },
      {
        name: "leftArm",
        parent: "body",
        pivot: [6, armPivotY, 0],
        cubes: [
          box([4.5, bodyY, -2], [4, bodyH, 4], [48, 32]),
          box([4.0, armPivotY - 2, -2.8], [5.2, 4.5, 5.6], [48, 32]),
          ...(opts.dualWeapon ? [box([6.0, 10, -17], [1.8, 2.6, 22], [0, 64])] : []),
          ...(opts.shield ? [box([8.4, 8, -5.5], [1.8, 13, 10], [64, 64])] : []),
        ],
      },
      {
        name: "rightLeg",
        pivot: [-2.2, legH, 0],
        cubes: [box([-4.2, 0, -2], [4, legH, 4], [96, 32])],
      },
      {
        name: "leftLeg",
        pivot: [2.2, legH, 0],
        cubes: [box([0.2, 0, -2], [4, legH, 4], [96, 32])],
      },
    ];

    return geoWrapper(`geometry.elden_${id}`, 128, 128, 3, 3, bones);
  };

  models["banished_knight.geo.json"] = makeMinion("banished_knight", { crest: true, shield: true });
  models["omenkiller.geo.json"] = makeMinion("omenkiller", { horns: true, dualWeapon: true });
  models["cleanrot_knight.geo.json"] = makeMinion("cleanrot_knight", { crest: true, weaponType: "spear", dualWeapon: true });
  models["crucible_knight.geo.json"] = makeMinion("crucible_knight", { axeCrest: true, shield: true });
  models["albinauric.geo.json"] = makeMinion("albinauric", {
    largeHead: true, shortBody: true, noCloak: true, weaponType: "club",
  });
  models["godrick_soldier.geo.json"] = makeMinion("godrick_soldier", {
    crest: true, weaponType: "spear", shield: true,
  });
  models["glintstone_sorcerer.geo.json"] = makeMinion("glintstone_sorcerer", {
    robeSkirt: true, weaponType: "staff", crest: true,
  });
  models["black_knife_assassin.geo.json"] = makeMinion("black_knife_assassin", {
    hood: true, weaponType: "dagger",
  });
  models["living_jar.geo.json"] = geoWrapper("geometry.elden_living_jar", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 10, 0],
      cubes: [
        box([-5.0, 5, -5.0], [10, 3, 10], [0, 0]),
        box([-6.8, 8, -6.8], [13.6, 9, 13.6], [0, 0]),
        box([-5.2, 17, -5.2], [10.4, 3, 10.4], [0, 0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 20, 0],
      cubes: [
        box([-5.8, 20, -5.8], [11.6, 2.8, 11.6], [48, 0]),
        box([-2.2, 22.8, -2.2], [4.4, 1.4, 4.4], [96, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-7, 15, 0],
      cubes: [box([-10.2, 9, -1.8], [3.4, 7.5, 3.6], [48, 32])],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [7, 15, 0],
      cubes: [box([6.8, 9, -1.8], [3.4, 7.5, 3.6], [48, 32])],
    },
    {
      name: "rightLeg",
      pivot: [-3, 5, 0],
      cubes: [box([-4.8, 0, -2], [3.6, 5.5, 4], [96, 32])],
    },
    {
      name: "leftLeg",
      pivot: [3, 5, 0],
      cubes: [box([1.2, 0, -2], [3.6, 5.5, 4], [96, 32])],
    },
  ]);

  // === v4.0 新規雑魚 6種 (128x128) ===
  // 10. 神肌の使徒 (長身細身＋高い神肌冠＋双刃神肌剥ぎ)
  models["godskin_apostle.geo.json"] = geoWrapper("geometry.elden_godskin_apostle", 128, 128, 3, 4, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        box([-4.2, 12, -2.4], [8.4, 15, 4.8], [0, 0]),
        box([-5.0, 2, -3.0], [10.0, 11, 6.0], [0, 32]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 27, 0],
      cubes: [
        box([-3.8, 27, -3.8], [7.6, 8.0, 7.6], [48, 0]),
        box([-3.2, 35, -3.2], [6.4, 5.5, 6.4], [96, 0]),
        box([-2.2, 40.5, -2.2], [4.4, 4.0, 4.4], [96, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-5.5, 25, 0],
      cubes: [
        box([-8.0, 12, -1.8], [3.6, 14, 3.6], [48, 32]),
        box([-6.8, 10, -24], [1.4, 1.4, 34], [0, 64]),
        box([-7.0, 9.6, -30], [1.8, 2.2, 7], [64, 64]),
        box([-7.0, 9.6, 9], [1.8, 2.2, 7], [64, 64]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [5.5, 25, 0],
      cubes: [
        box([4.4, 12, -1.8], [3.6, 14, 3.6], [48, 32]),
        box([4.5, 11, -5], [3.4, 3.4, 3.4], [64, 64]), // 黒炎玉
      ],
    },
    { name: "rightLeg", pivot: [-2.1, 12, 0], cubes: [box([-4.0, 0, -1.8], [3.6, 12, 3.6], [96, 32])] },
    { name: "leftLeg", pivot: [2.1, 12, 0], cubes: [box([0.4, 0, -1.8], [3.6, 12, 3.6], [96, 32])] },
  ]);

  // 11. 夜の騎兵 (漆黒軍馬＋騎乗黒騎士＋夜騎兵のグレイブ)
  models["nights_cavalry.geo.json"] = geoWrapper("geometry.elden_nights_cavalry", 128, 128, 4, 5, [
    {
      name: "body",
      pivot: [0, 14, 0],
      cubes: [
        box([-5.5, 11, -11.5], [11, 10, 23], [64, 64]),
        box([-3.5, 18, -16.5], [7, 9, 6.5], [64, 64], [18, 0, 0], [0, 20, -11]),
        box([-3.0, 24, -21.5], [6, 5.5, 8], [64, 64], [14, 0, 0], [0, 26, -16]),
        box([-1.5, 12, 11.5], [3, 9, 3], [96, 0], [26, 0, 0], [0, 20, 11.5]),
        // 騎乗騎士
        box([-4.5, 21, -3.5], [9, 13, 7], [0, 0]),
        box([-5.2, 13, 3.8], [10.4, 20, 1.6], [0, 32], [14, 0, 0], [0, 33, 3.8]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 34, 0],
      cubes: [
        box([-4.0, 34, -4.0], [8, 8, 8], [48, 0]),
        box([-1.5, 42, -3.5], [3.0, 4.0, 8.0], [96, 0]),
        box([-2.2, 36, 3.8], [4.4, 9.0, 4.0], [96, 0], [-20, 0, 0], [0, 41, 3.8]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-6.5, 32, 0],
      cubes: [
        box([-9.0, 21, -2], [4, 12, 4], [48, 32]),
        box([-7.8, 15, -28], [1.5, 1.5, 36], [0, 64]),
        box([-8.3, 14.5, -34], [2.5, 4.5, 7], [64, 64]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [6.5, 32, 0],
      cubes: [box([5.0, 21, -2], [4, 12, 4], [48, 32])],
    },
    { name: "frontRightLeg", pivot: [-3.8, 11, -7.5], cubes: [box([-5.5, 0, -9.5], [3.5, 11, 4], [96, 32])] },
    { name: "frontLeftLeg", pivot: [3.8, 11, -7.5], cubes: [box([2.0, 0, -9.5], [3.5, 11, 4], [96, 32])] },
    { name: "backRightLeg", pivot: [-3.8, 11, 7.5], cubes: [box([-5.5, 0, 5.5], [3.5, 11, 4], [96, 32])] },
    { name: "backLeftLeg", pivot: [3.8, 11, 7.5], cubes: [box([2.0, 0, 5.5], [3.5, 11, 4], [96, 32])] },
  ]);

  // 12. トロル (巨躯＋腹部空洞＋巨大トロル大剣)
  models["troll.geo.json"] = geoWrapper("geometry.elden_troll", 128, 128, 4, 5, [
    {
      name: "body",
      pivot: [0, 14, 0],
      cubes: [
        box([-7.5, 14, -4.5], [15, 17, 9], [0, 0]),
        box([-6.0, 11, -4.8], [12, 5, 2], [0, 32]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 31, -1],
      cubes: [
        box([-5.0, 31, -5.5], [10, 10, 10], [48, 0]),
        box([-4.2, 27, -6.0], [8.4, 5, 3], [96, 0]),
        box([-6.8, 38, -2.0], [2.4, 5.5, 2.4], [96, 0], [0, 0, -22], [-5, 38, 0]),
        box([4.4, 38, -2.0], [2.4, 5.5, 2.4], [96, 0], [0, 0, 22], [5, 38, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-10, 29, 0],
      cubes: [
        box([-13.0, 13, -2.5], [5, 17, 5], [48, 32]),
        box([-11.2, 10, -28], [2.0, 4.5, 28], [0, 64]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [10, 29, 0],
      cubes: [box([8.0, 13, -2.5], [5, 17, 5], [48, 32])],
    },
    { name: "rightLeg", pivot: [-4.0, 14, 0], cubes: [box([-6.5, 0, -2.5], [5, 14, 5], [96, 32])] },
    { name: "leftLeg", pivot: [4.0, 14, 0], cubes: [box([1.5, 0, -2.5], [5, 14, 5], [96, 32])] },
  ]);

  // 13. 血の貴族 (双角仮面＋血紅法衣＋螺旋血刺剣)
  models["sanguine_noble.geo.json"] = makeMinion("sanguine_noble", {
    horns: true, robeSkirt: true, weaponType: "spear",
  });

  // 14. インプ (小型石像ガーゴイル＋猫耳＋二股手斧)
  models["imp.geo.json"] = makeMinion("imp", {
    shortBody: true, noCloak: true, horns: true, weaponType: "club",
  });

  // 15. 腐敗の眷属 (蟲殻前傾＋多腕鎌＋腐敗のグレイブ)
  models["kindred_of_rot.geo.json"] = geoWrapper("geometry.elden_kindred_of_rot", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        box([-4.8, 11, -3.0], [9.6, 13, 6], [0, 0]),
        box([-4.0, 14, 2.8], [8.0, 10, 4], [0, 32], [-18, 0, 0], [0, 20, 2.8]),
        // 背中から生える虫腕鎌
        box([-8.5, 18, 2.0], [1.6, 8, 1.6], [64, 64], [35, 0, -25], [-5, 22, 2.0]),
        box([6.9, 18, 2.0], [1.6, 8, 1.6], [64, 64], [35, 0, 25], [5, 22, 2.0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, -2],
      cubes: [
        box([-4.2, 23, -6.2], [8.4, 7.5, 8.0], [48, 0]),
        box([-2.5, 24, -8.5], [5.0, 3.0, 3.0], [96, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-6, 22, 0],
      cubes: [
        box([-8.2, 11, -1.8], [3.4, 12, 3.6], [48, 32]),
        box([-7.0, 10, -23], [1.4, 1.4, 30], [0, 64]),
        box([-7.4, 9.5, -28], [2.2, 3.0, 6], [64, 64]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [6, 22, 0],
      cubes: [box([4.8, 11, -1.8], [3.4, 12, 3.6], [48, 32])],
    },
    { name: "rightLeg", pivot: [-2.2, 11, 0], cubes: [box([-4.0, 0, -1.8], [3.5, 11, 3.6], [96, 32])] },
    { name: "leftLeg", pivot: [2.2, 11, 0], cubes: [box([0.5, 0, -1.8], [3.5, 11, 3.6], [96, 32])] },
  ]);

  // === v4.0 NPC 8体 (128x128) ===
  // 1. メリナ (フード付き旅の巫女)
  models["npc_melina.geo.json"] = makeMinion("npc_melina", {
    hood: true, robeSkirt: true, weaponType: "dagger",
  });

  // 2. 鍛冶師ヒューグ (角付き混種鍛冶師＋鍛冶槌)
  models["npc_hewg.geo.json"] = geoWrapper("geometry.elden_npc_hewg", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 11, 0],
      cubes: [
        box([-4.8, 11, -2.8], [9.6, 13, 5.6], [0, 0]),
        box([-5.0, 4, -3.2], [10.0, 9, 1.6], [0, 32]), // 革前掛け
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, -1],
      cubes: [
        box([-4.2, 24, -4.6], [8.4, 8.2, 8.4], [48, 0]),
        box([-6.2, 29, -2.0], [2.2, 5.0, 2.2], [96, 0], [16, 0, -24], [-4.2, 30, 0]),
        box([4.0, 29, -2.0], [2.2, 5.0, 2.2], [96, 0], [16, 0, 24], [4.2, 30, 0]),
        box([-3.0, 21, -5.0], [6.0, 4.0, 2.0], [96, 0]), // 髭
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-6.2, 22, 0],
      cubes: [
        box([-8.8, 11, -2], [4, 12, 4], [48, 32]),
        box([-7.5, 11, -13], [1.4, 1.4, 14], [0, 64]),
        box([-8.8, 10, -16], [4.0, 3.6, 4.4], [64, 64]), // 鍛冶ハンマー
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [6.2, 22, 0],
      cubes: [box([4.8, 11, -2], [4, 12, 4], [48, 32])],
    },
    { name: "rightLeg", pivot: [-2.2, 11, 0], cubes: [box([-4.2, 0, -2], [4, 11, 4], [96, 32])] },
    { name: "leftLeg", pivot: [2.2, 11, 0], cubes: [box([0.2, 0, -2], [4, 11, 4], [96, 32])] },
  ]);

  // 3. 調霊師ローデリカ (深紅のフードケープ)
  models["npc_roderika.geo.json"] = makeMinion("npc_roderika", {
    hood: true, robeSkirt: true, weaponType: "dagger",
  });

  // 4. 双子の老婆 (ヴェール二重頭巾＋黄金の器)
  models["npc_twin_maidens.geo.json"] = geoWrapper("geometry.elden_npc_twin_maidens", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 10, 0],
      cubes: [
        box([-5.2, 0, -3.5], [10.4, 12, 7.0], [0, 32]),
        box([-4.8, 12, -3.0], [9.6, 12, 6.0], [0, 0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-5.5, 24, -4.0], [5.2, 7.5, 7.5], [48, 0]),
        box([0.3, 24, -4.0], [5.2, 7.5, 7.5], [48, 0]),
        box([-6.0, 29, -4.4], [12.0, 3.2, 8.4], [96, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-6, 22, 0],
      cubes: [
        box([-8.2, 12, -2], [3.5, 11, 4], [48, 32]),
        box([-4.0, 12, -7.5], [8.0, 2.5, 5.5], [64, 64]), // 黄金の捧げ鉢
      ],
    },
    { name: "leftArm", parent: "body", pivot: [6, 22, 0], cubes: [box([4.7, 12, -2], [3.5, 11, 4], [48, 32])] },
  ]);

  // 5. 百智卿ギデオン (百智の髭兜＋大杖)
  models["npc_gideon.geo.json"] = makeMinion("npc_gideon", {
    robeSkirt: true, weaponType: "staff", crest: true,
  });

  // 6. 魔女ラニ (白い大魔女帽子＋4腕人形)
  models["npc_ranni.geo.json"] = geoWrapper("geometry.elden_npc_ranni", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        box([-4.2, 12, -2.5], [8.4, 12, 5], [0, 0]),
        box([-5.6, 0, -3.6], [11.2, 12, 7.2], [0, 32]),
        // 4本腕の下段2本
        box([-7.5, 13, -4.0], [3.0, 7.5, 3.0], [48, 32], [-28, 0, 0], [-5.5, 18, 0]),
        box([4.5, 13, -4.0], [3.0, 7.5, 3.0], [48, 32], [-28, 0, 0], [5.5, 18, 0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-4.0, 24, -4.0], [8.0, 8.0, 8.0], [48, 0]),
        // 大きな白い魔女帽子
        box([-8.5, 30.8, -8.5], [17.0, 1.2, 17.0], [96, 0]),
        box([-4.2, 32.0, -4.2], [8.4, 4.5, 8.4], [96, 0], [6, 0, -5], [0, 32.0, 0]),
        box([-3.0, 36.0, -2.5], [6.0, 4.5, 6.0], [96, 0], [14, 0, -12], [0, 36.0, 0]),
        box([-1.8, 39.8, -0.8], [3.6, 4.2, 3.6], [96, 0], [24, 0, -18], [0, 39.8, 0]),
      ],
    },
    { name: "rightArm", parent: "body", pivot: [-5.5, 22, 0], cubes: [box([-7.8, 13, -1.8], [3.4, 10, 3.6], [48, 32])] },
    { name: "leftArm", parent: "body", pivot: [5.5, 22, 0], cubes: [box([4.4, 13, -1.8], [3.4, 10, 3.6], [48, 32])] },
    { name: "rightLeg", pivot: [-2, 10, 0], cubes: [box([-3.6, 0, -1.6], [3.2, 10, 3.2], [96, 32])] },
    { name: "leftLeg", pivot: [2, 10, 0], cubes: [box([0.4, 0, -1.6], [3.2, 10, 3.2], [96, 32])] },
  ]);

  // 7. 鉄拳アレキサンダー (巨大戦士の壺造形)
  models["npc_alexander.geo.json"] = geoWrapper("geometry.elden_npc_alexander", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        box([-6.2, 6, -6.2], [12.4, 3.5, 12.4], [0, 0]),
        box([-8.4, 9.5, -8.4], [16.8, 11, 16.8], [0, 0]),
        box([-6.4, 20.5, -6.4], [12.8, 3.5, 12.8], [0, 0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-7.2, 24, -7.2], [14.4, 3.2, 14.4], [48, 0]),
        box([-2.8, 27.2, -2.8], [5.6, 1.8, 5.6], [96, 0]),
      ],
    },
    { name: "rightArm", parent: "body", pivot: [-9, 18, 0], cubes: [box([-13.0, 11, -2.2], [4.4, 9.5, 4.4], [48, 32])] },
    { name: "leftArm", parent: "body", pivot: [9, 18, 0], cubes: [box([8.6, 11, -2.2], [4.4, 9.5, 4.4], [48, 32])] },
    { name: "rightLeg", pivot: [-3.5, 6, 0], cubes: [box([-5.8, 0, -2.4], [4.6, 6.5, 4.8], [96, 32])] },
    { name: "leftLeg", pivot: [3.5, 6, 0], cubes: [box([1.2, 0, -2.4], [4.6, 6.5, 4.8], [96, 32])] },
  ]);

  // 8. 放浪の商人カーレ (赤い旅帽＋大荷＋杖)
  models["npc_kale.geo.json"] = geoWrapper("geometry.elden_npc_kale", 128, 128, 3, 3, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        box([-4.5, 12, -2.5], [9, 12, 5], [0, 0]),
        box([-5.0, 2, -3.0], [10, 10, 6], [0, 32]),
        box([-4.5, 14, 2.8], [9, 11, 5.5], [64, 64]), // 背中の商人の大荷物
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-4.0, 24, -4.0], [8, 8, 8], [48, 0]),
        box([-4.5, 30.5, -4.5], [9, 3.5, 9], [96, 0]),
        box([-3.0, 34, -2.5], [6, 3.5, 6], [96, 0], [18, 0, 0], [0, 34, 0]),
        box([-3.2, 20.5, -4.4], [6.4, 4.5, 2.0], [96, 0]), // 白髭
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-6, 22, 0],
      cubes: [
        box([-8.5, 12, -2], [4, 12, 4], [48, 32]),
        box([-7.2, 4, -5.5], [1.4, 22, 1.4], [0, 64]),
      ],
    },
    { name: "leftArm", parent: "body", pivot: [6, 22, 0], cubes: [box([4.5, 12, -2], [4, 12, 4], [48, 32])] },
    { name: "rightLeg", pivot: [-2.2, 12, 0], cubes: [box([-4.2, 0, -2], [4, 12, 4], [96, 32])] },
    { name: "leftLeg", pivot: [2.2, 12, 0], cubes: [box([0.2, 0, -2], [4, 12, 4], [96, 32])] },
  ]);

  // === v4.0 霊体 3種 (128x128 青白い霊体) ===
  // 1. はぐれ狼霊体 (四足狼モデル)
  models["spirit_wolf.geo.json"] = geoWrapper("geometry.elden_spirit_wolf", 128, 128, 3, 2, [
    {
      name: "body",
      pivot: [0, 9, 0],
      cubes: [
        box([-3.2, 6, -6.5], [6.4, 6.0, 13.0], [0, 0]),
        box([-3.6, 6.5, -7.2], [7.2, 6.6, 5.2], [0, 32]), // 首毛
        box([-1.2, 7.5, 6.5], [2.4, 2.4, 7.5], [96, 0], [-22, 0, 0], [0, 9, 6.5]), // 尻尾
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 11, -7],
      cubes: [
        box([-3.0, 8.5, -12.0], [6.0, 5.5, 5.5], [48, 0]),
        box([-1.6, 8.8, -15.5], [3.2, 2.8, 3.8], [48, 0]), // 狼口吻
        box([-2.8, 14.0, -9.0], [1.6, 2.4, 1.4], [96, 0]),
        box([1.2, 14.0, -9.0], [1.6, 2.4, 1.4], [96, 0]),
      ],
    },
    { name: "frontRightLeg", pivot: [-2.0, 6, -4.5], cubes: [box([-3.0, 0, -5.5], [2.0, 6.5, 2.2], [96, 32])] },
    { name: "frontLeftLeg", pivot: [2.0, 6, -4.5], cubes: [box([1.0, 0, -5.5], [2.0, 6.5, 2.2], [96, 32])] },
    { name: "backRightLeg", pivot: [-2.0, 6, 4.5], cubes: [box([-3.0, 0, 3.5], [2.0, 6.5, 2.2], [96, 32])] },
    { name: "backLeftLeg", pivot: [2.0, 6, 4.5], cubes: [box([1.0, 0, 3.5], [2.0, 6.5, 2.2], [96, 32])] },
  ]);

  // 2. 写し身の雫霊体 (銀雫の騎士)
  models["spirit_mimic.geo.json"] = makeMinion("spirit_mimic", { crest: true, shield: true });

  // 3. 黒き刃、ティシー霊体 (フード＋赤黒死刃)
  models["spirit_tiche.geo.json"] = makeMinion("spirit_tiche", { hood: true, weaponType: "dagger" });

  // === v4.0 霊馬トレント (128x128 角と鞍付き騎乗霊馬) ===
  models["torrent.geo.json"] = geoWrapper("geometry.elden_torrent", 128, 128, 4, 4, [
    {
      name: "body",
      pivot: [0, 12, 0],
      cubes: [
        // 馬胴体
        box([-5.2, 10, -11.0], [10.4, 10, 22], [0, 0]),
        // 鞍＆鞍袋
        box([-5.6, 19.2, -3.5], [11.2, 1.8, 8.5], [0, 32]),
        box([-6.8, 13.5, 1.5], [1.6, 5.5, 5.5], [64, 64]),
        box([5.2, 13.5, 1.5], [1.6, 5.5, 5.5], [64, 64]),
        // 首＆たてがみ
        box([-3.2, 17, -16.0], [6.4, 9.5, 6.5], [0, 0], [18, 0, 0], [0, 19, -11]),
        box([-1.0, 18, -10.5], [2.0, 10.0, 2.4], [96, 0], [18, 0, 0], [0, 19, -11]),
        // 馬頭＆霊馬の双角
        box([-2.8, 23.5, -21.5], [5.6, 5.2, 8.2], [48, 0], [12, 0, 0], [0, 26, -16]),
        box([-4.2, 28.5, -16.0], [1.6, 5.5, 1.6], [96, 0], [-14, 0, -24], [-2.8, 28.5, -16]),
        box([2.6, 28.5, -16.0], [1.6, 5.5, 1.6], [96, 0], [-14, 0, 24], [2.8, 28.5, -16]),
        // 尻尾
        box([-1.5, 11, 11.0], [3.0, 9.0, 3.0], [96, 0], [26, 0, 0], [0, 19, 11.0]),
      ],
    },
    { name: "frontRightLeg", pivot: [-3.5, 10, -7.5], cubes: [box([-5.2, 0, -9.2], [3.4, 10, 3.6], [96, 32])] },
    { name: "frontLeftLeg", pivot: [3.5, 10, -7.5], cubes: [box([1.8, 0, -9.2], [3.4, 10, 3.6], [96, 32])] },
    { name: "backRightLeg", pivot: [-3.5, 10, 7.5], cubes: [box([-5.2, 0, 5.8], [3.4, 10, 3.6], [96, 32])] },
    { name: "backLeftLeg", pivot: [3.5, 10, 7.5], cubes: [box([1.8, 0, 5.8], [3.4, 10, 3.6], [96, 32])] },
  ]);

  // ==========================================
  // ボス 9体 (256x256 独立UV・原作忠実パーツ)
  // ==========================================
  // 1. ツリーガード (黄金甲冑馬＋騎馬騎士＋大盾＋黄金ハルバード)
  models["tree_sentinel.geo.json"] = geoWrapper("geometry.elden_tree_sentinel", 256, 256, 6, 7, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        // 黄金甲冑馬の胴体＆馬鎧スカート
        box([-7.5, 13, -15.0], [15, 13, 30], [0, 64]),
        box([-8.2, 10, -14.0], [16.4, 5, 28], [0, 192]),
        // 軍馬首＆黄金馬面
        box([-4.5, 22, -21.0], [9, 12, 8], [0, 64], [18, 0, 0], [0, 24, -15]),
        box([-4.0, 29, -27.5], [8, 7, 10], [0, 64], [14, 0, 0], [0, 32, -21]),
        box([-1.0, 36, -24.5], [2, 5, 5], [160, 0]),
        // 馬尻尾
        box([-2.0, 14, 15.0], [4, 11, 4], [160, 0], [28, 0, 0], [0, 24, 15]),
        // 騎乗騎士胴体＆緋色マント
        box([-6.0, 26, -5.0], [12, 16, 10], [0, 0]),
        box([-7.0, 18, 5.2], [14, 24, 2.0], [0, 192], [16, 0, 0], [0, 41, 5.2]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 42, 0],
      cubes: [
        box([-4.8, 42, -4.8], [9.6, 9.6, 9.6], [96, 0]),
        // 黄金兜クレスト＆白馬毛飾り
        box([-1.4, 51, -5.0], [2.8, 4.5, 10.0], [96, 0]),
        box([-2.2, 46, 4.0], [4.4, 10.0, 5.0], [160, 0], [-20, 0, 0], [0, 51, 4.0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-8.5, 40, 0],
      cubes: [
        box([-11.5, 27, -2.5], [5, 14, 5], [0, 0]),
        // 黄金のハルバード（長柄＋槍穂＋三日月黄金斧刃）
        box([-10.0, 18, -36], [2.0, 2.0, 48], [192, 0]),
        box([-10.5, 20.0, -35], [3.0, 9.0, 7.0], [192, 0]),
        box([-9.8, 17.8, -42], [1.6, 2.4, 8.0], [192, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [8.5, 40, 0],
      cubes: [
        box([6.5, 27, -2.5], [5, 14, 5], [0, 0]),
        // 黄金樹の大盾
        box([8.5, 19, -11], [3.0, 22, 16], [128, 128]),
      ],
    },
    {
      name: "frontRightLeg",
      pivot: [-5.0, 14, -10.0],
      cubes: [box([-7.0, 0, -12.5], [4.5, 14, 5], [0, 128])],
    },
    {
      name: "frontLeftLeg",
      pivot: [5.0, 14, -10.0],
      cubes: [box([2.5, 0, -12.5], [4.5, 14, 5], [0, 128])],
    },
    {
      name: "backRightLeg",
      pivot: [-5.0, 14, 10.0],
      cubes: [box([-7.0, 0, 7.5], [4.5, 14, 5], [0, 128])],
    },
    {
      name: "backLeftLeg",
      pivot: [5.0, 14, 10.0],
      cubes: [box([2.5, 0, 7.5], [4.5, 14, 5], [0, 128])],
    },
  ]);

  // 2. 忌み鬼、マルギット (256x256 強化版)
  models["margit.geo.json"] = geoWrapper("geometry.elden_margit", 256, 256, 5, 6, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-7.5, 16, -5.0], [15, 20, 10], [0, 0]),
        box([-8.5, 6, 5.0], [17, 29, 2.0], [0, 64], [10, 0, 0], [0, 35, 5.0]),
        box([-7.0, 4, 6.4], [14, 24, 1.6], [0, 64], [15, 0, 0], [0, 28, 6.4]),
        box([-9.2, 24, -4.0], [18.4, 12, 9.5], [0, 64]),
        box([-2.2, 15, 5.2], [4.4, 4.2, 10], [0, 128], [-18, 0, 0], [0, 17, 5.2]),
        box([-1.6, 12, 14.5], [3.2, 3.2, 9], [0, 128], [-8, 12, 0], [0, 13.5, 14.5]),
        box([-1.0, 11, 22.5], [2.0, 2.2, 7], [0, 128], [6, -10, 0], [0, 12, 22.5]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 36, 0],
      cubes: [
        box([-5.2, 36, -5.2], [10.4, 10.4, 10.4], [96, 0]),
        box([-3.8, 32, -5.6], [7.6, 5.0, 2.2], [96, 26]),
        box([-8.0, 43, -2.0], [2.8, 10.0, 2.8], [160, 0], [15, 0, -28], [-6, 44, 0]),
        box([5.2, 43, -2.0], [2.8, 9.0, 2.8], [160, 0], [15, 0, 28], [6, 44, 0]),
        box([-4.5, 45, -4.5], [2.2, 7.0, 2.2], [160, 0], [-25, 0, -16], [-4, 45, -3]),
        box([2.2, 45, 1.5], [2.0, 6.0, 2.0], [160, 0], [25, 0, 14], [3, 45, 2]),
        box([-1.0, 46, -2.0], [1.8, 5.0, 1.8], [160, 0], [-10, 0, 12], [0, 46, -2]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-9.5, 34, 0],
      cubes: [
        box([-12.5, 18, -2.5], [5.5, 17, 5], [0, 128]),
        box([-11.0, 14, -24], [2.6, 2.6, 36], [192, 0]),
        box([-11.5, 15, -30], [3.6, 3.6, 7], [192, 0], [18, 0, 0], [-10, 15, -24]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [9.5, 34, 0],
      cubes: [
        box([7.0, 18, -2.5], [5.5, 17, 5], [0, 128]),
        box([6.5, 13, -7], [5.5, 5.5, 1.8], [128, 128]),
        box([8.4, 14.5, -27], [1.8, 3.2, 22], [128, 128]),
      ],
    },
    {
      name: "rightLeg",
      pivot: [-3.8, 16, 0],
      cubes: [
        box([-6.2, 2, -2.5], [5, 14, 5], [0, 128]),
        box([-6.5, 0, -4.5], [5.6, 2.4, 7], [0, 128]),
      ],
    },
    {
      name: "leftLeg",
      pivot: [3.8, 16, 0],
      cubes: [
        box([1.2, 2, -2.5], [5, 14, 5], [0, 128]),
        box([0.9, 0, -4.5], [5.6, 2.4, 7], [0, 128]),
      ],
    },
  ]);

  // 3. 星砕きのラダーン (愛馬レナード＋巨体黒金鎧＋赤立て髪＋二刀星砕き)
  models["radahn.geo.json"] = geoWrapper("geometry.elden_radahn", 256, 256, 7, 7, [
    {
      name: "body",
      pivot: [0, 14, 0],
      cubes: [
        // 足下の小さな愛馬レナード（体躯＋首＋頭）
        box([-3.6, 7, -9.0], [7.2, 7.0, 18.0], [128, 128]),
        box([-2.2, 11, -13.0], [4.4, 7.0, 5.0], [128, 128], [20, 0, 0], [0, 13, -9]),
        box([-2.4, 15, -17.5], [4.8, 4.5, 6.5], [128, 128]),
        // 巨大なラダーン胴体＆黄金大肩甲＋ボロ赤マント
        box([-10.5, 14, -6.5], [21, 24, 13], [0, 0]),
        box([-16.0, 31, -6.0], [7, 8, 12], [0, 192]),
        box([9.0, 31, -6.0], [7, 8, 12], [0, 192]),
        box([-11.0, 4, 6.5], [22, 33, 2.2], [0, 64], [12, 0, 0], [0, 37, 6.5]),
        box([-5.5, 10, -7.2], [11, 10, 1.5], [0, 64]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 38, 0],
      cubes: [
        box([-5.5, 38, -5.5], [11, 11, 11], [96, 0]),
        // 黄金の大角（左右）
        box([-12.5, 44, -2.0], [7.2, 3.4, 3.4], [0, 192], [0, 0, 22], [-5.5, 45, 0]),
        box([5.3, 44, -2.0], [7.2, 3.4, 3.4], [0, 192], [0, 0, -22], [5.5, 45, 0]),
        box([-14.5, 47, -1.6], [3.0, 7.0, 3.0], [0, 192]),
        box([11.5, 47, -1.6], [3.0, 7.0, 3.0], [0, 192]),
        // 炎のような赤立て髪
        box([-2.6, 48.5, -3.5], [5.2, 7.5, 12.0], [160, 0], [-14, 0, 0], [0, 49, 0]),
        box([-3.6, 38, 5.2], [7.2, 13, 5.0], [160, 0], [-22, 0, 0], [0, 45, 5.2]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-13, 35, 0],
      cubes: [
        box([-16.5, 17, -3.5], [6.5, 19, 7], [0, 128]),
        // 右手：星砕きの大剣
        box([-14.5, 13, -44], [2.4, 7.0, 44], [192, 0]),
        box([-16.5, 11.5, -10], [6.4, 10.0, 2.5], [0, 192]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [13, 35, 0],
      cubes: [
        box([10.0, 17, -3.5], [6.5, 19, 7], [0, 128]),
        // 左手：星砕きの大剣（二刀流）
        box([12.1, 13, -44], [2.4, 7.0, 44], [192, 0]),
        box([10.1, 11.5, -10], [6.4, 10.0, 2.5], [0, 192]),
      ],
    },
    // レナードの4本の細い脚
    { name: "frontRightLeg", pivot: [-2.6, 7, -6.5], cubes: [box([-3.5, 0, -7.5], [1.8, 7, 1.8], [128, 128])] },
    { name: "frontLeftLeg", pivot: [2.6, 7, -6.5], cubes: [box([1.7, 0, -7.5], [1.8, 7, 1.8], [128, 128])] },
    { name: "backRightLeg", pivot: [-2.6, 7, 6.5], cubes: [box([-3.5, 0, 5.5], [1.8, 7, 1.8], [128, 128])] },
    { name: "backLeftLeg", pivot: [2.6, 7, 6.5], cubes: [box([1.7, 0, 5.5], [1.8, 7, 1.8], [128, 128])] },
  ]);

  // 4. 血の君主、モーグ (巻き角＋黒金聖衣＋黒い堕天使翼＋三叉聖槍)
  models["mohg.geo.json"] = geoWrapper("geometry.elden_mohg", 256, 256, 6, 7, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-8.0, 16, -5.0], [16, 22, 10], [0, 0]),
        // 王朝の紅黒法衣（裾）
        box([-9.2, 2, -6.0], [18.4, 15, 12], [0, 64]),
        box([-9.6, 32, -5.5], [19.2, 6, 11], [0, 64]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 38, 0],
      cubes: [
        box([-5.2, 38, -5.2], [10.4, 10.4, 10.4], [96, 0]),
        box([-3.5, 34, -5.6], [7.0, 4.5, 2.0], [96, 28]),
        // 特徴的な非対称の巻き角群
        box([-9.5, 45, -2.0], [4.5, 9.0, 3.0], [160, 0], [12, 0, -28], [-6, 46, 0]),
        box([-12.5, 49, -4.5], [3.5, 6.0, 3.5], [160, 0], [-35, 0, 18], [-10, 50, -2]),
        box([5.0, 45, -2.0], [4.0, 8.5, 3.0], [160, 0], [12, 0, 26], [6, 46, 0]),
        box([4.0, 43, -7.0], [2.5, 3.5, 5.0], [160, 0], [25, -20, 0], [6, 45, -4]), // 目に刺さる角
      ],
    },
    {
      name: "wings",
      parent: "body",
      pivot: [0, 33, 5],
      cubes: [
        // 巨大な黒い堕天使の翼
        box([-30, 26, 5.5], [22, 16, 2.2], [0, 128], [8, -18, 16], [-8, 34, 5.5]),
        box([-38, 16, 9.0], [16, 14, 1.8], [0, 128], [12, -24, 28], [-22, 26, 8.0]),
        box([8, 26, 5.5], [22, 16, 2.2], [0, 128], [8, 18, -16], [8, 34, 5.5]),
        box([22, 16, 9.0], [16, 14, 1.8], [0, 128], [12, 24, -28], [22, 26, 8.0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-10, 35, 0],
      cubes: [
        box([-13.2, 18, -2.8], [5.5, 18, 5.6], [0, 0]),
        // モーグウィンの三叉聖槍
        box([-11.2, 14, -36], [2.0, 2.0, 50], [192, 0]),
        box([-14.8, 13.5, -38], [9.2, 2.6, 2.6], [192, 0]),
        box([-11.2, 14, -49], [2.0, 2.0, 13], [192, 0]),
        box([-15.2, 14, -45], [1.6, 1.6, 9], [192, 0]),
        box([-7.0, 14, -45], [1.6, 1.6, 9], [192, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [10, 35, 0],
      cubes: [
        box([7.7, 18, -2.8], [5.5, 18, 5.6], [0, 0]),
        box([8.4, 15, -7], [4.0, 4.0, 5.0], [192, 0]),
      ],
    },
    { name: "rightLeg", pivot: [-4, 16, 0], cubes: [box([-6.5, 0, -2.5], [5, 16, 5], [128, 128])] },
    { name: "leftLeg", pivot: [4, 16, 0], cubes: [box([1.5, 0, -2.5], [5, 16, 5], [128, 128])] },
  ]);

  // 5. 最初の王、ゴッドフレイ (王＋白銀獅子セローシュ＋両刃王斧)
  models["godfrey.geo.json"] = geoWrapper("geometry.elden_godfrey", 256, 256, 6, 7, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-9.0, 17, -5.5], [18, 21, 11], [0, 0]),
        // 白金王衣＆王マント
        box([-10.0, 3, 5.6], [20, 34, 2.0], [0, 64], [10, 0, 0], [0, 37, 5.6]),
        box([-6.5, 4, -5.8], [13, 14, 1.5], [0, 0]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 38, 0],
      cubes: [
        box([-5.0, 38, -5.0], [10, 10, 10], [96, 0]),
        // エルデの王冠＆白銀の髭・長髪
        box([-5.5, 46, -5.5], [11, 4.0, 11], [160, 0]),
        box([-4.2, 32, -5.8], [8.4, 7.0, 2.5], [160, 0]),
        box([-5.4, 30, 3.8], [10.8, 14, 3.5], [160, 0], [-14, 0, 0], [0, 42, 4]),
      ],
    },
    {
      name: "serosh",
      parent: "body",
      pivot: [0, 36, 5],
      cubes: [
        // 背後に宿る白銀獅子セローシュ（胴＋大鬣＋獅子頭＋前脚爪）
        box([-7.5, 34, 4.0], [15, 14, 10], [128, 128]),
        box([-9.5, 38, -1.0], [19, 15, 8], [128, 128]),
        box([-5.5, 41, -8.5], [11, 10, 8], [128, 128]),
        box([-3.8, 39, -12.0], [7.6, 5.0, 4.5], [128, 128]),
        // 王の両肩を掴む獅子の前腕
        box([-12.5, 34, -5.0], [4.5, 5.5, 11], [128, 128]),
        box([8.0, 34, -5.0], [4.5, 5.5, 11], [128, 128]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-11.5, 35, 0],
      cubes: [
        box([-14.5, 18, -3.0], [6, 18, 6], [0, 128]),
        // ゴッドフレイの王斧（巨大両刃・片側欠け）
        box([-12.5, 14, -38], [2.2, 2.2, 46], [192, 0]),
        box([-12.5, 16, -34], [2.2, 10.0, 11.0], [192, 0]),
        box([-12.5, 6, -33], [2.2, 8.0, 7.0], [192, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [11.5, 35, 0],
      cubes: [box([8.5, 18, -3.0], [6, 18, 6], [0, 128])],
    },
    { name: "rightLeg", pivot: [-4.5, 17, 0], cubes: [box([-7.5, 0, -3], [6, 17, 6], [0, 128])] },
    { name: "leftLeg", pivot: [4.5, 17, 0], cubes: [box([1.5, 0, -3], [6, 17, 6], [0, 128])] },
  ]);

  // 6. 黒き剣のマリケス (256x256 強化版)
  models["maliketh.geo.json"] = geoWrapper("geometry.elden_maliketh", 256, 256, 6, 6, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-7.5, 17, -4.5], [15, 20, 9], [0, 0]),
        box([-8.8, 5, 4.8], [17.6, 30, 2.0], [0, 64], [12, 0, 0], [0, 35, 4.8]),
        box([-7.0, 3, 6.5], [14, 24, 1.5], [0, 64], [18, 0, 0], [0, 29, 6.5]),
        box([-6.5, 30, 3.0], [13, 8, 5], [128, 128], [-15, 0, 0], [0, 34, 4]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 37, -1],
      cubes: [
        box([-5.6, 37, -6.2], [11.2, 10, 11.2], [96, 0]),
        box([-3.6, 37.5, -11.5], [7.2, 5.5, 6.0], [96, 28]),
        box([-6.0, 46, -1], [2.5, 7.5, 3.0], [96, 0], [-10, 0, -16], [-5, 46, 0]),
        box([3.5, 46, -1], [2.5, 7.5, 3.0], [96, 0], [-10, 0, 16], [5, 46, 0]),
        box([-5.0, 35, 4.5], [10.0, 10.0, 4.5], [128, 128], [-22, 0, 0], [0, 40, 4.5]),
        box([-7.5, 33, 2.0], [3.5, 9.0, 4.0], [128, 128], [-18, 0, 16], [-6, 38, 3]),
        box([4.0, 33, 2.0], [3.5, 9.0, 4.0], [128, 128], [-18, 0, -16], [6, 38, 3]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-10, 35, 0],
      cubes: [
        box([-13.2, 18, -3], [5.8, 18, 6], [0, 128]),
        box([-13.5, 13, -8], [7.0, 6.5, 2.4], [0, 0]),
        box([-11.2, 13.5, -42], [2.4, 5.8, 42], [192, 0]),
        box([-11.6, 15.0, -45], [3.2, 3.0, 6], [192, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [10, 35, 0],
      cubes: [
        box([7.4, 18, -3], [5.8, 18, 6], [0, 128]),
        box([7.8, 15, -9], [1.2, 1.4, 7], [192, 0]),
        box([9.8, 15, -10], [1.2, 1.4, 8], [192, 0]),
        box([11.8, 15, -9], [1.2, 1.4, 7], [192, 0]),
      ],
    },
    {
      name: "rightLeg",
      pivot: [-4, 17, 0],
      cubes: [
        box([-6.5, 6, -2.5], [5, 11, 5.5], [0, 128], [-12, 0, 0], [-4, 12, 0]),
        box([-6.2, 0, -3.5], [4.6, 7, 5], [0, 128]),
      ],
    },
    {
      name: "leftLeg",
      pivot: [4, 17, 0],
      cubes: [
        box([1.5, 6, -2.5], [5, 11, 5.5], [0, 128], [-12, 0, 0], [4, 12, 0]),
        box([1.6, 0, -3.5], [4.6, 7, 5], [0, 128]),
      ],
    },
  ]);

  // 7. 竜王プラキドサクス (双頭長い首＆龍頭＋4枚翼＋黄金鱗＋長尾)
  models["placidusax.geo.json"] = geoWrapper("geometry.elden_placidusax", 256, 256, 10, 9, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        // 巨大古竜胴体＋黄金胸鱗＋欠けた第3の首跡
        box([-11, 14, -15], [22, 18, 32], [0, 0]),
        box([-8, 12, -13], [16, 4, 28], [128, 128]),
        box([-3, 28, -17], [6, 7, 6], [192, 0]),
      ],
    },
    {
      name: "neckLeft",
      parent: "body",
      pivot: [-6, 28, -14],
      cubes: [
        box([-9.5, 28, -22], [6, 12, 7], [0, 0], [18, 0, -10], [-6, 28, -15]),
        box([-10.5, 38, -26], [5.5, 12, 6.5], [0, 0], [8, 0, -6], [-8, 38, -22]),
        box([-12.0, 48, -35], [8.5, 7, 11], [96, 0]),
        box([-10.5, 48, -42], [5.5, 4, 7], [96, 28]),
        // 黄金角
        box([-13.5, 54, -29], [2.4, 7, 2.4], [160, 0], [-25, 0, -15], [-11, 54, -30]),
        box([-5.0, 54, -29], [2.4, 7, 2.4], [160, 0], [-25, 0, 15], [-6, 54, -30]),
      ],
    },
    {
      name: "neckRight",
      parent: "body",
      pivot: [6, 28, -14],
      cubes: [
        box([3.5, 28, -22], [6, 12, 7], [0, 0], [18, 0, 10], [6, 28, -15]),
        box([5.0, 38, -26], [5.5, 12, 6.5], [0, 0], [8, 0, 6], [8, 38, -22]),
        box([3.5, 48, -35], [8.5, 7, 11], [96, 0]),
        box([5.0, 48, -42], [5.5, 4, 7], [96, 28]),
        box([2.5, 54, -29], [2.4, 7, 2.4], [160, 0], [-25, 0, -15], [5, 54, -30]),
        box([11.0, 54, -29], [2.4, 7, 2.4], [160, 0], [-25, 0, 15], [10, 54, -30]),
      ],
    },
    {
      name: "wings",
      parent: "body",
      pivot: [0, 30, 0],
      cubes: [
        // 上段大翼（左右）
        box([-44, 30, -4], [34, 2.5, 18], [0, 64], [0, -10, 22], [-10, 30, 0]),
        box([10, 30, -4], [34, 2.5, 18], [0, 64], [0, 10, -22], [10, 30, 0]),
        // 下段副翼（左右・計4枚翼）
        box([-36, 22, 4], [26, 2.0, 14], [0, 64], [0, -14, -12], [-10, 22, 6]),
        box([10, 22, 4], [26, 2.0, 14], [0, 64], [0, 14, 12], [10, 22, 6]),
      ],
    },
    {
      name: "tail",
      parent: "body",
      pivot: [0, 18, 17],
      cubes: [
        box([-6.5, 14, 17], [13, 10, 16], [0, 128], [-6, 0, 0], [0, 18, 17]),
        box([-4.5, 12, 33], [9, 7, 16], [0, 128], [-4, 10, 0], [0, 15, 33]),
        box([-2.5, 10, 49], [5, 5, 16], [192, 0], [6, -8, 0], [0, 12, 49]),
      ],
    },
    { name: "frontRightLeg", pivot: [-10, 14, -10], cubes: [box([-14, 0, -13], [6, 15, 6], [0, 128])] },
    { name: "frontLeftLeg", pivot: [10, 14, -10], cubes: [box([8, 0, -13], [6, 15, 6], [0, 128])] },
    { name: "backRightLeg", pivot: [-10, 14, 10], cubes: [box([-14, 0, 7], [6, 15, 6], [0, 128])] },
    { name: "backLeftLeg", pivot: [10, 14, 10], cubes: [box([8, 0, 7], [6, 15, 6], [0, 128])] },
  ]);

  // 8. ミケラの刃、マレニア (黄金翼兜＋赤長髪＋義手刀＋朱い蝶翼)
  models["malenia.geo.json"] = geoWrapper("geometry.elden_malenia", 256, 256, 6, 6, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-5.5, 17, -3.5], [11, 19, 7], [0, 0]),
        box([-7.0, 2, -4.5], [14, 16, 9], [0, 128]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 36, 0],
      cubes: [
        box([-4.5, 36, -4.5], [9, 9, 9], [96, 0]),
        // 黄金の翼兜（左右3段）
        box([-11.5, 40, -1], [7.2, 3.5, 1.5], [192, 0], [0, -14, 24], [-4.5, 41, 0]),
        box([-14.5, 43, 0], [7.0, 2.8, 1.2], [192, 0], [0, -16, 34], [-9, 43, 0]),
        box([4.3, 40, -1], [7.2, 3.5, 1.5], [192, 0], [0, 14, -24], [4.5, 41, 0]),
        box([7.5, 43, 0], [7.0, 2.8, 1.2], [192, 0], [0, 16, -34], [9, 43, 0]),
        // 流れる赤い長髪
        box([-4.2, 22, 4.2], [8.4, 16, 2.6], [160, 0], [-14, 0, 0], [0, 37, 4.2]),
      ],
    },
    {
      name: "wings",
      parent: "body",
      pivot: [0, 30, 4],
      cubes: [
        // 朱い腐敗の蝶翼（上下4枚羽）
        box([-30, 26, 5], [24, 14, 1.6], [128, 128], [6, -16, 22], [-6, 32, 5]),
        box([6, 26, 5], [24, 14, 1.6], [128, 128], [6, 16, -22], [6, 32, 5]),
        box([-24, 14, 6], [18, 12, 1.4], [128, 128], [8, -18, -18], [-6, 22, 6]),
        box([6, 14, 6], [18, 12, 1.4], [128, 128], [8, 18, 18], [6, 22, 6]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-8, 34, 0],
      cubes: [
        // 黄金の義手
        box([-10.5, 18, -2.0], [4.2, 16, 4.0], [0, 64]),
        // マレニアの義手刀（長大黄金刀）
        box([-9.2, 17, -42], [1.4, 2.4, 42], [64, 64]),
        box([-10.4, 16.5, -6], [3.8, 3.4, 1.8], [0, 64]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [8, 34, 0],
      cubes: [box([6.3, 18, -2.0], [4.2, 16, 4.0], [0, 0])],
    },
    { name: "rightLeg", pivot: [-3, 17, 0], cubes: [box([-5.0, 0, -2.2], [4, 17, 4.4], [0, 128])] },
    { name: "leftLeg", pivot: [3, 17, 0], cubes: [box([1.0, 0, -2.2], [4, 17, 4.4], [0, 128])] },
  ]);

  // 9. エルデの獣 (256x256 強化版)
  models["elden_beast.geo.json"] = geoWrapper("geometry.elden_elden_beast", 256, 256, 9, 9, [
    {
      name: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-10, 14, -10], [20, 26, 20], [0, 0]),
        box([-7.5, 17, -11.5], [15, 19, 3], [0, 64]),
        box([-2.0, 28, 9], [4, 12, 6], [192, 0], [-20, 0, 0], [0, 32, 9]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 40, -2],
      cubes: [
        box([-5.0, 40, -5.0], [10, 9, 10], [0, 0], [8, 0, 0], [0, 40, 0]),
        box([-4.2, 48, -3.8], [8.4, 9, 8.4], [0, 0], [12, 0, 0], [0, 48, 0]),
        box([-3.8, 56, -2.5], [7.6, 7, 7.6], [0, 64], [-10, 0, 0], [0, 56, 0]),
        box([-6.5, 62, -6.5], [13, 8, 13], [0, 64]),
        box([-16, 65, -2], [32, 3.2, 4.2], [192, 0]),
        box([-18, 67.5, -1.5], [4, 5, 3], [192, 0], [0, 0, -25], [-16, 67, 0]),
        box([14, 67.5, -1.5], [4, 5, 3], [192, 0], [0, 0, 25], [16, 67, 0]),
      ],
    },
    {
      name: "wings",
      parent: "body",
      pivot: [0, 34, 6],
      cubes: [
        box([-32, 28, 7], [22, 14, 2.4], [0, 128], [0, -16, 14], [-10, 34, 7]),
        box([-42, 22, 11], [18, 10, 2.0], [192, 0], [0, -24, 22], [-26, 28, 10]),
        box([-26, 18, 9], [16, 9, 2.0], [0, 128], [0, -12, -10], [-10, 22, 9]),
        box([10, 28, 7], [22, 14, 2.4], [0, 128], [0, 16, -14], [10, 34, 7]),
        box([24, 22, 11], [18, 10, 2.0], [192, 0], [0, 24, -22], [26, 28, 10]),
        box([10, 18, 9], [16, 9, 2.0], [0, 128], [0, 12, 10], [10, 22, 9]),
      ],
    },
    {
      name: "tail",
      parent: "body",
      pivot: [0, 16, 10],
      cubes: [
        box([-6.5, 9, 10], [13, 12, 14], [0, 0], [-10, 0, 0], [0, 16, 10]),
        box([-5.0, 6, 23], [10, 9, 14], [0, 64], [-6, 8, 0], [0, 10, 23]),
        box([-3.6, 4, 36], [7.2, 6.5, 14], [0, 128], [4, -10, 0], [0, 7, 36]),
        box([-2.0, 3, 49], [4.0, 4.5, 12], [192, 0], [8, 0, 0], [0, 5, 49]),
        box([-8.0, 2, 59], [16.0, 2.5, 10], [192, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-12, 34, 0],
      cubes: [
        box([-17.5, 14, -3.5], [6, 22, 7], [0, 0]),
        box([-15.0, 10, -44], [2.4, 3.6, 48], [192, 0]),
        box([-16.8, 12, -38], [2.0, 2.4, 34], [192, 64], [0, 8, 0], [-14.5, 12, -22]),
        box([-13.2, 8.5, -38], [2.0, 2.4, 34], [192, 64], [0, -8, 0], [-14.5, 10, -22]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [12, 34, 0],
      cubes: [
        box([11.5, 14, -3.5], [6, 22, 7], [0, 0]),
        box([12.0, 9, -5.0], [1.4, 5, 1.4], [192, 0]),
        box([14.5, 9, -5.0], [1.4, 5, 1.4], [192, 0]),
      ],
    },
  ]);

  // ルーンの落とし物
  models["lost_runes.geo.json"] = geoWrapper("geometry.elden_lost_runes", 32, 32, 2, 3, [
    {
      name: "core",
      pivot: [0, 14, 0],
      cubes: [
        box([-3.5, 10.5, -3.5], [7, 7, 7], [0, 0]),
        box([-6, 13, -1], [12, 2, 2], [0, 0], [0, 0, 45], [0, 14, 0]),
        box([-1, 8, -1], [2, 22, 2], [0, 0]),
      ],
    },
  ]);

  return models;
}

// ==========================================
// 4. ブロック用 3D モデル
// ==========================================
export function buildBlockGeometries() {
  return {
    "site_of_grace.geo.json": geoWrapper("geometry.elden_site_of_grace", 32, 32, 2, 2, [
      {
        name: "base",
        pivot: [0, 0, 0],
        cubes: [
          box([-5, 0, -5], [10, 2, 10], [0, 16]),
          box([-3, 2, -3], [6, 2, 6], [0, 16]),
          box([-3.5, 5, -0.8], [7, 9, 1.6], [0, 0], [0, 45, 0], [0, 9, 0]),
          box([-3.5, 5, -0.8], [7, 9, 1.6], [0, 0], [0, -45, 0], [0, 9, 0]),
        ],
      },
    ]),
    "boss_altar.geo.json": geoWrapper("geometry.elden_boss_altar", 32, 32, 2, 3, [
      {
        name: "altar",
        pivot: [0, 0, 0],
        cubes: [
          box([-7, 0, -7], [14, 3, 14], [0, 0]),
          box([-5, 3, -5], [10, 11, 10], [0, 0]),
          box([-6, 14, -6], [12, 2, 12], [0, 0]),
          box([-2.5, 17, -2.5], [5, 5, 5], [0, 0], [0, 45, 0], [0, 19.5, 0]),
        ],
      },
    ]),
  };
}

// ==========================================
// 5. アニメーション・コントローラー (Bedrock +24 Yオフセット完全補正)
// ==========================================
export function buildWeaponAnimationsAndControllers() {
  const animations = {
    "elden_weapons.animation.json": {
      format_version: "1.10.0",
      animations: {
        "animation.elden_weapon.hold_third_person": {
          loop: true,
          bones: {
            rightItem: {
              position: [0, 24, 0],
            },
            weapon_body: {
              rotation: [85, 0, 0],
              position: [0, 0, 0],
            },
          },
        },
        "animation.elden_weapon.hold_first_person": {
          loop: true,
          bones: {
            rightItem: {
              position: [0, 24, 0],
            },
            weapon_body: {
              rotation: [50, -45, -15],
              position: [-5, 3, 6],
              scale: 0.68,
            },
          },
        },
        "animation.elden_weapon.swing_first_person": {
          loop: false,
          animation_length: 0.35,
          bones: {
            rightItem: {
              position: [0, 24, 0],
            },
            weapon_body: {
              rotation: {
                "0.0": [50, -45, -15],
                "0.14": [125, -26, 18],
                "0.35": [50, -45, -15],
              },
              position: {
                "0.0": [-5, 3, 6],
                "0.14": [-8, -4, 0],
                "0.35": [-5, 3, 6],
              },
              scale: 0.68,
            },
          },
        },
      },
    },
    "elden_mobs.animation.json": {
      format_version: "1.10.0",
      animations: {
        "animation.elden_mob.walk": {
          loop: true,
          bones: {
            rightLeg: { rotation: ["math.sin(query.anim_time * 320) * 28", 0, 0] },
            leftLeg: { rotation: ["-math.sin(query.anim_time * 320) * 28", 0, 0] },
            rightArm: { rotation: ["-math.sin(query.anim_time * 320) * 22", 0, 0] },
            leftArm: { rotation: ["math.sin(query.anim_time * 320) * 20", 0, 0] },
          },
        },
        "animation.elden_mob.attack": {
          loop: false,
          animation_length: 0.45,
          bones: {
            rightArm: {
              rotation: {
                "0.0": [0, 0, 0],
                "0.2": [-105, 0, 0],
                "0.45": [0, 0, 0],
              },
            },
          },
        },
        "animation.elden_quadruped.walk": {
          loop: true,
          bones: {
            frontRightLeg: { rotation: ["math.sin(query.anim_time * 320) * 26", 0, 0] },
            backLeftLeg: { rotation: ["math.sin(query.anim_time * 320) * 26", 0, 0] },
            frontLeftLeg: { rotation: ["-math.sin(query.anim_time * 320) * 26", 0, 0] },
            backRightLeg: { rotation: ["-math.sin(query.anim_time * 320) * 26", 0, 0] },
          },
        },
        "animation.elden_winged.flap": {
          loop: true,
          bones: {
            wings: { rotation: ["math.sin(query.anim_time * 160) * 12", 0, 0] },
          },
        },
        "animation.elden_placidusax.idle": {
          loop: true,
          bones: {
            wings: { rotation: ["math.sin(query.anim_time * 120) * 10", 0, 0] },
            neckLeft: { rotation: ["math.sin(query.anim_time * 90) * 6", "math.cos(query.anim_time * 70) * 8", 0] },
            neckRight: { rotation: ["math.cos(query.anim_time * 90) * 6", "-math.sin(query.anim_time * 70) * 8", 0] },
            tail: { rotation: [0, "math.sin(query.anim_time * 100) * 12", 0] },
          },
        },
        "animation.elden_beast.float": {
          loop: true,
          bones: {
            body: { position: [0, "math.sin(query.anim_time * 120) * 2.5", 0] },
            wings: { rotation: ["math.sin(query.anim_time * 140) * 10", 0, 0] },
            tail: { rotation: ["math.cos(query.anim_time * 120) * 10", "math.sin(query.anim_time * 120) * 14", 0] },
          },
        },
        "animation.elden_lost_runes.spin": {
          loop: true,
          bones: {
            core: {
              rotation: [0, "query.anim_time * 90", 0],
              position: [0, "math.sin(query.anim_time * 180) * 2", 0],
            },
          },
        },
      },
    },
  };

  const animationControllers = {
    "elden_weapons.json": {
      format_version: "1.10.0",
      animation_controllers: {
        "controller.animation.elden_weapon.hold": {
          initial_state: "third_person",
          states: {
            third_person: {
              animations: ["hold_third"],
              transitions: [{ first_person_idle: "c.is_first_person" }],
            },
            first_person_idle: {
              animations: ["hold_first"],
              transitions: [
                { third_person: "!c.is_first_person" },
                { first_person_swing: "query.attack_time > 0" },
              ],
            },
            first_person_swing: {
              animations: ["swing_first"],
              transitions: [
                { first_person_idle: "query.anim_time_finished" },
                { third_person: "!c.is_first_person" },
              ],
            },
          },
        },
      },
    },
    "elden_mobs.json": {
      format_version: "1.10.0",
      animation_controllers: {
        "controller.animation.elden_mob.move": {
          initial_state: "idle",
          states: {
            idle: {
              transitions: [
                { walking: "query.modified_move_speed > 0.05" },
                { attacking: "query.attack_time > 0" },
              ],
            },
            walking: {
              animations: ["walk"],
              transitions: [
                { idle: "query.modified_move_speed <= 0.05" },
                { attacking: "query.attack_time > 0" },
              ],
            },
            attacking: {
              animations: ["attack"],
              transitions: [{ idle: "query.anim_time_finished" }],
            },
          },
        },
        "controller.animation.elden_quadruped.move": {
          initial_state: "idle",
          states: {
            idle: {
              transitions: [{ walking: "query.modified_move_speed > 0.05" }],
            },
            walking: {
              animations: ["walk"],
              transitions: [{ idle: "query.modified_move_speed <= 0.05" }],
            },
          },
        },
      },
    },
  };

  const renderControllers = {
    "elden_entities.render_controllers.json": {
      format_version: "1.10.0",
      render_controllers: {
        "controller.render.elden_entity": {
          geometry: "Geometry.default",
          materials: [{ "*": "Material.default" }],
          textures: ["Texture.default"],
        },
      },
    },
  };

  return { animations, animationControllers, renderControllers };
}
