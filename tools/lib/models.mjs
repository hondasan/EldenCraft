function box(origin, size, uv, rotation, pivot) {
  const cube = { origin, size, uv };
  if (rotation) cube.rotation = rotation;
  if (pivot) cube.pivot = pivot;
  return cube;
}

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

// ==========================================
// 1. 武器 8種の 3D ボクセルモデル
// ==========================================
export function buildWeaponGeometries() {
  const models = {};

  const makeKatana = (id, length = 26, curve = true) =>
    geoWrapper(`geometry.elden_${id}`, 64, 64, 3, 4, [
      {
        name: "rightItem",
        pivot: [0, 0, 0],
        binding: "q.item_slot_to_bone_name(context.item_slot)",
        cubes: [
          // 柄
          box([-0.75, -5, -0.75], [1.5, 6, 1.5], [0, 32]),
          // 柄頭
          box([-1.0, -6, -1.0], [2.0, 1.2, 2.0], [32, 0]),
          // 鍔
          box([-2.0, 1, -2.0], [4.0, 1.0, 4.0], [32, 0]),
          // 刀身下部
          box([-0.55, 2, -1.1], [1.1, length * 0.45, 2.0], [0, 0]),
          // 刀身中〜上部（反り表現）
          box(
            [-0.5, 2 + length * 0.43, curve ? -1.45 : -1.05],
            [1.0, length * 0.45, 1.85],
            [0, 0],
            curve ? [-4, 0, 0] : undefined,
            [0, 2 + length * 0.43, 0]
          ),
          // 切先
          box(
            [-0.35, 2 + length * 0.85, curve ? -1.8 : -0.9],
            [0.7, 3.8, 1.3],
            [32, 32],
            curve ? [-8, 0, 0] : undefined,
            [0, 2 + length * 0.85, 0]
          ),
        ],
      },
    ]);

  models["moonveil.geo.json"] = makeKatana("moonveil", 25, true);
  models["rivers_of_blood.geo.json"] = makeKatana("rivers_of_blood", 27, true);
  models["hand_of_malenia.geo.json"] = makeKatana("hand_of_malenia", 31, true);

  // 暗月の大剣
  models["dark_moon_greatsword.geo.json"] = geoWrapper("geometry.elden_dark_moon_greatsword", 64, 64, 4, 5, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
      cubes: [
        box([-0.9, -6, -0.9], [1.8, 7, 1.8], [0, 32]),
        box([-1.4, -7.5, -1.4], [2.8, 1.6, 2.8], [32, 0]),
        // 装飾クロスガード
        box([-5.2, 1, -1.2], [10.4, 1.8, 2.4], [32, 0]),
        box([-6.0, 2.2, -0.9], [1.6, 2.2, 1.8], [32, 32]),
        box([4.4, 2.2, -0.9], [1.6, 2.2, 1.8], [32, 32]),
        // 幅広の月光刀身
        box([-2.2, 2.8, -0.7], [4.4, 24, 1.4], [0, 0]),
        box([-1.3, 26.8, -0.55], [2.6, 4.5, 1.1], [32, 32]),
        box([-0.6, 31.3, -0.4], [1.2, 2.5, 0.8], [32, 32]),
      ],
    },
  ]);

  // 星砕きの大剣（特大の極厚湾曲刃）
  models["starscourge_greatsword.geo.json"] = geoWrapper("geometry.elden_starscourge_greatsword", 64, 64, 5, 6, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
      cubes: [
        box([-1.1, -7, -1.1], [2.2, 8.5, 2.2], [0, 32]),
        box([-1.7, -8.8, -1.7], [3.4, 2.0, 3.4], [32, 0]),
        box([-5.8, 1.5, -1.5], [11.6, 2.2, 3.0], [32, 0]),
        // 極大ブレード
        box([-3.2, 3.7, -1.0], [6.4, 21, 2.0], [0, 0]),
        box([-3.6, 24.7, -0.9], [7.2, 8.0, 1.8], [32, 32], [0, 0, -5], [0, 24.7, 0]),
        box([-2.0, 32.2, -0.7], [4.0, 4.5, 1.4], [0, 0]),
      ],
    },
  ]);

  // 輝石の杖
  models["glintstone_staff.geo.json"] = geoWrapper("geometry.elden_glintstone_staff", 64, 64, 3, 4, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
      cubes: [
        box([-0.75, -10, -0.75], [1.5, 29, 1.5], [0, 32]),
        box([-1.5, 18.5, -1.5], [3.0, 2.0, 3.0], [32, 0]),
        // 先端の冠と輝石結晶
        box([-2.6, 20.5, -0.8], [1.2, 4.5, 1.6], [32, 0]),
        box([1.4, 20.5, -0.8], [1.2, 4.5, 1.6], [32, 0]),
        box([-1.6, 21.0, -1.6], [3.2, 5.5, 3.2], [32, 32], [12, 25, 0], [0, 23, 0]),
      ],
    },
  ]);

  // 蟻棘のレイピア
  models["antspur_rapier.geo.json"] = geoWrapper("geometry.elden_antspur_rapier", 64, 64, 3, 4, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
      cubes: [
        box([-0.6, -5, -0.6], [1.2, 6, 1.2], [0, 32]),
        // カップガード
        box([-2.2, 0.8, -2.2], [4.4, 1.4, 4.4], [32, 0]),
        box([-2.6, 2.0, -2.6], [5.2, 1.2, 5.2], [32, 0]),
        // 細長い刺突刃と棘
        box([-0.45, 2.5, -0.45], [0.9, 25, 0.9], [0, 0]),
        box([-0.9, 11, -0.35], [1.8, 1.2, 0.7], [32, 32]),
        box([-0.35, 18, -0.9], [0.7, 1.2, 1.8], [32, 32]),
      ],
    },
  ]);

  // 断胴の大鉈
  models["executioners_greataxe.geo.json"] = geoWrapper("geometry.elden_executioners_greataxe", 64, 64, 4, 5, [
    {
      name: "rightItem",
      pivot: [0, 0, 0],
      binding: "q.item_slot_to_bone_name(context.item_slot)",
      cubes: [
        box([-1.0, -8, -1.0], [2.0, 31, 2.0], [0, 32]),
        box([-1.5, -9.5, -1.5], [3.0, 2.0, 3.0], [32, 0]),
        // 巨大な片刃大鉈ヘッド
        box([-1.3, 15, -3.5], [2.6, 15, 7.5], [0, 0]),
        box([-0.9, 13.5, -6.5], [1.8, 17, 3.2], [0, 0]),
        box([-0.5, 12.5, -8.2], [1.0, 18.5, 1.8], [32, 32]),
      ],
    },
  ]);

  return models;
}

// ==========================================
// 2. 雑魚3種・ボス3体・落とし物の 3D モデル
// ==========================================
export function buildEntityGeometries() {
  const models = {};

  // 共通騎士ベース（失地騎士・忌み潰し・腐敗の騎士）
  const makeKnight = (id, opts) => {
    const bones = [
      {
        name: "body",
        pivot: [0, 12, 0],
        cubes: [
          box([-4.5, 12, -2.5], [9, 12, 5], [0, 0]),
          // マント
          box([-5, 6, 2.6], [10, 18, 1.2], [0, 32], [7, 0, 0], [0, 24, 2.6]),
        ],
      },
      {
        name: "head",
        parent: "body",
        pivot: [0, 24, 0],
        cubes: [
          box([-4, 24, -4], [8, 8, 8], [8, 8]),
          ...(opts.crest ? [box([-1, 32, -3], [2, 4, 7], [0, 32])] : []),
          ...(opts.horns
            ? [
                box([-5, 30, -1], [2, 5, 2], [28, 0], [0, 0, -20], [-4, 30, 0]),
                box([3, 30, -1], [2, 5, 2], [28, 0], [0, 0, 20], [4, 30, 0]),
              ]
            : []),
        ],
      },
      {
        name: "rightArm",
        parent: "body",
        pivot: [-6, 22, 0],
        cubes: [
          box([-8.5, 12, -2], [4, 12, 4], [0, 0]),
          box([-9, 20, -2.8], [5, 4.5, 5.6], [16, 0]), // 肩甲
          // 右手武器
          box([-7.5, 10, -16], [1.6, 2.2, 22], [48, 0]),
        ],
      },
      {
        name: "leftArm",
        parent: "body",
        pivot: [6, 22, 0],
        cubes: [
          box([4.5, 12, -2], [4, 12, 4], [0, 0]),
          box([4, 20, -2.8], [5, 4.5, 5.6], [16, 0]),
          ...(opts.dualWeapon ? [box([6, 10, -15], [1.6, 2.4, 20], [48, 0])] : []),
        ],
      },
      {
        name: "rightLeg",
        pivot: [-2.2, 12, 0],
        cubes: [box([-4.2, 0, -2], [4, 12, 4], [0, 16])],
      },
      {
        name: "leftLeg",
        pivot: [2.2, 12, 0],
        cubes: [box([0.2, 0, -2], [4, 12, 4], [0, 16])],
      },
    ];
    return geoWrapper(`geometry.elden_${id}`, 64, 64, 3, 3, bones);
  };

  models["banished_knight.geo.json"] = makeKnight("banished_knight", { crest: true });
  models["omenkiller.geo.json"] = makeKnight("omenkiller", { horns: true, dualWeapon: true });
  models["cleanrot_knight.geo.json"] = makeKnight("cleanrot_knight", { crest: true });

  // 忌み鬼、マルギット (128x128)
  models["margit.geo.json"] = geoWrapper("geometry.elden_margit", 128, 128, 4, 5, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-7, 16, -4.5], [14, 20, 9], [0, 64]),
        // ボロマント
        box([-8, 6, 4.6], [16, 28, 2], [0, 64], [10, 0, 0], [0, 34, 4.6]),
        // 忌み尻尾
        box([-2, 15, 5], [4, 4, 16], [0, 0], [-20, 0, 0], [0, 17, 5]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 36, 0],
      cubes: [
        box([-5, 36, -5], [10, 10, 10], [16, 32]),
        // 左右の忌み角
        box([-8, 43, -2], [3, 9, 3], [0, 0], [15, 0, -28], [-6, 44, 0]),
        box([5, 43, -2], [3, 9, 3], [0, 0], [15, 0, 28], [6, 44, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-9, 34, 0],
      cubes: [
        box([-12, 18, -2.5], [5, 17, 5], [0, 0]),
        // 呪いの杖
        box([-10.5, 14, -22], [2.5, 2.5, 34], [96, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [9, 34, 0],
      cubes: [
        box([7, 18, -2.5], [5, 17, 5], [0, 0]),
        // 左手の光の剣
        box([8.5, 15, -18], [1.8, 3.0, 20], [96, 64]),
      ],
    },
    {
      name: "rightLeg",
      pivot: [-3.5, 16, 0],
      cubes: [box([-6, 0, -2.5], [5, 16, 5], [0, 0])],
    },
    {
      name: "leftLeg",
      pivot: [3.5, 16, 0],
      cubes: [box([1, 0, -2.5], [5, 16, 5], [0, 0])],
    },
  ]);

  // 黒き剣のマリケス (128x128)
  models["maliketh.geo.json"] = geoWrapper("geometry.elden_maliketh", 128, 128, 5, 5, [
    {
      name: "body",
      pivot: [0, 18, 0],
      cubes: [
        box([-7.5, 17, -4.5], [15, 20, 9], [0, 0]),
        box([-8.5, 5, 4.6], [17, 30, 2], [0, 64], [12, 0, 0], [0, 35, 4.6]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 37, -1],
      cubes: [
        // 獣の兜＆長口吻
        box([-5.5, 37, -6], [11, 10, 11], [0, 0]),
        box([-3.5, 37.5, -11], [7, 6, 6], [0, 64]),
        // 獣耳
        box([-6, 46, -1], [2.5, 7, 3], [0, 0], [-10, 0, -15], [-5, 46, 0]),
        box([3.5, 46, -1], [2.5, 7, 3], [0, 0], [-10, 0, 15], [5, 46, 0]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-10, 35, 0],
      cubes: [
        box([-13, 18, -3], [5.5, 18, 6], [0, 0]),
        // 巨大な黒き剣
        box([-11, 14, -34], [2.2, 5.0, 38], [96, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [10, 35, 0],
      cubes: [box([7.5, 18, -3], [5.5, 18, 6], [0, 0])],
    },
    {
      name: "rightLeg",
      pivot: [-4, 17, 0],
      cubes: [box([-6.5, 0, -3], [5, 17, 6], [0, 64])],
    },
    {
      name: "leftLeg",
      pivot: [4, 17, 0],
      cubes: [box([1.5, 0, -3], [5, 17, 6], [0, 64])],
    },
  ]);

  // エルデの獣 (128x128: 巨大星雲龍神)
  models["elden_beast.geo.json"] = geoWrapper("geometry.elden_elden_beast", 128, 128, 8, 8, [
    {
      name: "body",
      pivot: [0, 24, 0],
      cubes: [
        box([-10, 14, -10], [20, 26, 20], [0, 0]),
        // 胸部星雲コア
        box([-7, 18, -11], [14, 18, 3], [0, 64]),
      ],
    },
    {
      name: "head",
      parent: "body",
      pivot: [0, 40, -2],
      cubes: [
        // 長い首＆神秘的頭部
        box([-4.5, 40, -4.5], [9, 16, 9], [0, 0]),
        box([-6.5, 56, -7], [13, 8, 14], [0, 64]),
        box([-14, 59, -2], [28, 3, 4], [0, 64]), // 三日月角
      ],
    },
    {
      name: "wings",
      parent: "body",
      pivot: [0, 32, 6],
      cubes: [
        box([-34, 24, 7], [24, 18, 2.5], [0, 0], [0, -18, 12], [-10, 32, 7]),
        box([10, 24, 7], [24, 18, 2.5], [0, 0], [0, 18, -12], [10, 32, 7]),
      ],
    },
    {
      name: "tail",
      parent: "body",
      pivot: [0, 16, 10],
      cubes: [
        box([-6, 8, 10], [12, 12, 20], [0, 0], [-12, 0, 0], [0, 16, 10]),
        box([-3.5, 4, 28], [7, 7, 22], [0, 64], [-6, 0, 0], [0, 8, 28]),
      ],
    },
    {
      name: "rightArm",
      parent: "body",
      pivot: [-12, 34, 0],
      cubes: [
        box([-17, 14, -3.5], [6, 22, 7], [0, 0]),
        // 黄金の聖剣（ラダゴン剣）
        box([-15, 10, -40], [2.4, 5.5, 44], [96, 0]),
      ],
    },
    {
      name: "leftArm",
      parent: "body",
      pivot: [12, 34, 0],
      cubes: [box([11, 14, -3.5], [6, 22, 7], [0, 0])],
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
// 3. ブロック用 3D モデル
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
          // 黄金の火柱クロス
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
// 4. アタッチアブル・アニメーション・レンダーコントローラー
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
              rotation: [90, 0, 0],
              position: [0, 0, 0],
            },
          },
        },
        "animation.elden_weapon.hold_first_person": {
          loop: true,
          bones: {
            rightItem: {
              rotation: [55, -18, 12],
              position: [2, 2, -2],
              scale: 0.72,
            },
          },
        },
        "animation.elden_weapon.swing_first_person": {
          loop: false,
          animation_length: 0.35,
          bones: {
            rightItem: {
              rotation: {
                "0.0": [55, -18, 12],
                "0.15": [115, -28, 30],
                "0.35": [55, -18, 12],
              },
              position: {
                "0.0": [2, 2, -2],
                "0.15": [0, -1, -5],
                "0.35": [2, 2, -2],
              },
              scale: 0.72,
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
