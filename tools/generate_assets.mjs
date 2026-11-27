import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WEAPON_LIST } from "../src/definitions/weapons.ts";
import { ARMOR_ITEM_LIST } from "../src/definitions/armors.ts";
import { ELDEN_MOBS } from "../src/definitions/mobs.ts";
import { TALISMAN_LIST } from "../src/definitions/talismans.ts";
import { INCANTATION_SCROLLS } from "../src/definitions/incantations.ts";
import { CONSUMABLE_RUNES, SPIRIT_ASH_LIST, ELDEN_NPCS } from "../src/definitions/items.ts";
import {
  generatePackIcon,
  generateItemTextures,
  generateWeapon3DTextures,
  generateArmorLayerTextures,
  generateBlockTextures,
  generateEntityTextures,
} from "./lib/textures.mjs";
import {
  buildWeaponGeometries,
  buildArmorGeometries,
  buildEntityGeometries,
  buildBlockGeometries,
  buildWeaponAnimationsAndControllers,
} from "./lib/models.mjs";
import { buildAllParticles, generateParticleTextures } from "./lib/particles.mjs";
import { generateUiTextures, buildUiJsonFiles } from "./lib/ui.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUILD_BP = path.join(ROOT, "build", "BP");
const BUILD_RP = path.join(ROOT, "build", "RP");
const OVERRIDE_DIR = path.join(ROOT, "assets_override");

// 固定 UUID（再インポート時に重複パックにならないように固定）
export const BP_UUID = "9c3d418a-5e4b-4b2e-9c0e-1a2b3c4d5e01";
export const BP_DATA_UUID = "9c3d418a-5e4b-4b2e-9c0e-1a2b3c4d5e02";
export const BP_SCRIPT_UUID = "9c3d418a-5e4b-4b2e-9c0e-1a2b3c4d5e03";
export const RP_UUID = "9c3d418a-5e4b-4b2e-9c0e-1a2b3c4d5e11";
export const RP_RES_UUID = "9c3d418a-5e4b-4b2e-9c0e-1a2b3c4d5e12";
export const PACK_VERSION = [4, 0, 0];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath, obj) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + "\n", "utf8");
}

function writeBin(filePath, buf) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, buf);
}

function writeText(filePath, text) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, text, "utf8");
}

function copyDirMerge(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirMerge(srcPath, dstPath);
    } else if (entry.isFile() && !entry.name.startsWith(".")) {
      ensureDir(path.dirname(dstPath));
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
  return count;
}

export function generateAllAssets() {
  fs.rmSync(BUILD_BP, { recursive: true, force: true });
  fs.rmSync(BUILD_RP, { recursive: true, force: true });
  ensureDir(BUILD_BP);
  ensureDir(BUILD_RP);

  // ==========================================
  // 1. Manifests (v4.0.0)
  // ==========================================
  writeJson(path.join(BUILD_BP, "manifest.json"), {
    format_version: 2,
    header: {
      name: "pack.name",
      description: "pack.description",
      uuid: BP_UUID,
      version: PACK_VERSION,
      min_engine_version: [1, 21, 90],
    },
    modules: [
      {
        type: "data",
        uuid: BP_DATA_UUID,
        version: PACK_VERSION,
      },
      {
        type: "script",
        language: "javascript",
        uuid: BP_SCRIPT_UUID,
        version: PACK_VERSION,
        entry: "scripts/main.js",
      },
    ],
    dependencies: [
      { uuid: RP_UUID, version: PACK_VERSION },
      { module_name: "@minecraft/server", version: "2.0.0" },
      { module_name: "@minecraft/server-ui", version: "2.0.0" },
    ],
  });

  writeJson(path.join(BUILD_RP, "manifest.json"), {
    format_version: 2,
    header: {
      name: "pack.name",
      description: "pack.description",
      uuid: RP_UUID,
      version: PACK_VERSION,
      min_engine_version: [1, 21, 90],
    },
    modules: [
      {
        type: "resources",
        uuid: RP_RES_UUID,
        version: PACK_VERSION,
      },
    ],
  });

  const iconPng = generatePackIcon();
  writeBin(path.join(BUILD_BP, "pack_icon.png"), iconPng);
  writeBin(path.join(BUILD_RP, "pack_icon.png"), iconPng);

  // ==========================================
  // 2. BP Items (武器33種 + 防具44種 + コア・v4.0全アイテム)
  // ==========================================
  for (const w of WEAPON_LIST) {
    const skillComponent =
      w.id === "elden:golden_order_seal"
        ? { "elden:incantation_seal": {} }
        : { "elden:weapon_skill": {} };
    writeJson(path.join(BUILD_BP, "items", `${w.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: w.id,
          menu_category: {
            category: "equipment",
            group: "minecraft:itemGroup.name.sword",
          },
        },
        components: {
          "minecraft:display_name": {
            value: `item.${w.id}.name`,
          },
          "minecraft:icon": `elden_${w.shortId}`,
          "minecraft:damage": w.baseDamage,
          "minecraft:max_stack_size": 1,
          "minecraft:hand_equipped": true,
          "minecraft:enchantable": {
            value: 14,
            slot: "sword",
          },
          ...skillComponent,
        },
      },
    });
  }

  const ARMOR_ENCHANT_SLOT = {
    helmet: "armor_head",
    chestplate: "armor_torso",
    leggings: "armor_legs",
    boots: "armor_feet",
  };
  const ARMOR_MENU_GROUP = {
    helmet: "minecraft:itemGroup.name.helmet",
    chestplate: "minecraft:itemGroup.name.chestplate",
    leggings: "minecraft:itemGroup.name.leggings",
    boots: "minecraft:itemGroup.name.boots",
  };

  for (const armor of ARMOR_ITEM_LIST) {
    writeJson(path.join(BUILD_BP, "items", `${armor.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: armor.id,
          menu_category: {
            category: "equipment",
            group: ARMOR_MENU_GROUP[armor.slotKind],
          },
        },
        components: {
          "minecraft:display_name": {
            value: `item.${armor.id}.name`,
          },
          "minecraft:icon": `elden_${armor.shortId}`,
          "minecraft:max_stack_size": 1,
          "minecraft:durability": {
            max_durability: armor.durability,
          },
          "minecraft:wearable": {
            slot: armor.minecraftSlot,
            protection: armor.protection,
          },
          "minecraft:enchantable": {
            slot: ARMOR_ENCHANT_SLOT[armor.slotKind],
            value: 12,
          },
        },
      },
    });
  }

  // 緋雫の聖杯瓶
  writeJson(path.join(BUILD_BP, "items", "flask_crimson.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:flask_crimson",
        menu_category: { category: "equipment" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:flask_crimson.name" },
        "minecraft:icon": "elden_flask_crimson",
        "minecraft:max_stack_size": 1,
        "minecraft:glint": true,
        "elden:flask_crimson": {},
      },
    },
  });

  // 祝福の導き
  writeJson(path.join(BUILD_BP, "items", "grace_guidance.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:grace_guidance",
        menu_category: { category: "equipment" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:grace_guidance.name" },
        "minecraft:icon": "elden_grace_guidance",
        "minecraft:max_stack_size": 1,
        "minecraft:glint": true,
        "elden:grace_guidance": {},
      },
    },
  });

  // 黄金の種子
  writeJson(path.join(BUILD_BP, "items", "golden_seed.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:golden_seed",
        menu_category: { category: "items" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:golden_seed.name" },
        "minecraft:icon": "elden_golden_seed",
        "minecraft:max_stack_size": 16,
        "minecraft:glint": true,
      },
    },
  });

  // 設置可能な祝福アイテム
  writeJson(path.join(BUILD_BP, "items", "site_of_grace_item.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:site_of_grace_item",
        menu_category: { category: "items" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:site_of_grace_item.name" },
        "minecraft:icon": "elden_site_of_grace_item",
        "minecraft:max_stack_size": 16,
        "minecraft:block_placer": {
          block: "elden:site_of_grace",
        },
      },
    },
  });

  // 追憶（エルデの獣撃破記念）
  writeJson(path.join(BUILD_BP, "items", "elden_remembrance.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:elden_remembrance",
        menu_category: { category: "items" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:elden_remembrance.name" },
        "minecraft:icon": "elden_remembrance",
        "minecraft:max_stack_size": 16,
        "minecraft:glint": true,
      },
    },
  });

  // === v4.0 新規アイテム ===
  // 消費ルーン 4種
  for (const r of CONSUMABLE_RUNES) {
    writeJson(path.join(BUILD_BP, "items", `${r.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: r.itemId,
          menu_category: { category: "items" },
        },
        components: {
          "minecraft:display_name": { value: `item.${r.itemId}.name` },
          "minecraft:icon": `elden_${r.shortId}`,
          "minecraft:max_stack_size": 64,
          "minecraft:glint": r.amount >= 5000,
          "elden:consumable_rune": { amount: r.amount },
        },
      },
    });
  }

  // 鍛石
  writeJson(path.join(BUILD_BP, "items", "smithing_stone.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:smithing_stone",
        menu_category: { category: "items" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:smithing_stone.name" },
        "minecraft:icon": "elden_smithing_stone",
        "minecraft:max_stack_size": 64,
      },
    },
  });

  // 霊馬の指笛
  writeJson(path.join(BUILD_BP, "items", "torrent_whistle.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:torrent_whistle",
        menu_category: { category: "equipment" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:torrent_whistle.name" },
        "minecraft:icon": "elden_torrent_whistle",
        "minecraft:max_stack_size": 1,
        "minecraft:glint": true,
        "elden:torrent_whistle": {},
      },
    },
  });

  // 霊呼びの鈴
  writeJson(path.join(BUILD_BP, "items", "spirit_bell.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:spirit_bell",
        menu_category: { category: "equipment" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:spirit_bell.name" },
        "minecraft:icon": "elden_spirit_bell",
        "minecraft:max_stack_size": 1,
        "minecraft:glint": true,
        "elden:spirit_bell": {},
      },
    },
  });

  // タリスマンポーチ
  writeJson(path.join(BUILD_BP, "items", "talisman_pouch.json"), {
    format_version: "1.21.90",
    "minecraft:item": {
      description: {
        identifier: "elden:talisman_pouch",
        menu_category: { category: "equipment" },
      },
      components: {
        "minecraft:display_name": { value: "item.elden:talisman_pouch.name" },
        "minecraft:icon": "elden_talisman_pouch",
        "minecraft:max_stack_size": 1,
        "minecraft:glint": true,
        "elden:talisman_pouch": {},
      },
    },
  });

  // タリスマン 10種
  for (const t of TALISMAN_LIST) {
    writeJson(path.join(BUILD_BP, "items", `${t.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: t.itemId,
          menu_category: { category: "items" },
        },
        components: {
          "minecraft:display_name": { value: `item.${t.itemId}.name` },
          "minecraft:icon": `elden_${t.shortId}`,
          "minecraft:max_stack_size": 1,
          "minecraft:glint": t.rarity === 5,
          "elden:talisman_item": { talisman_id: t.id },
        },
      },
    });
  }

  // 祈祷書 6種
  for (const s of INCANTATION_SCROLLS) {
    writeJson(path.join(BUILD_BP, "items", `${s.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: s.itemId,
          menu_category: { category: "items" },
        },
        components: {
          "minecraft:display_name": { value: `item.${s.itemId}.name` },
          "minecraft:icon": `elden_${s.shortId}`,
          "minecraft:max_stack_size": 16,
          "minecraft:glint": true,
          "elden:incantation_scroll": { incantation_id: s.incantationId },
        },
      },
    });
  }

  // 遺灰 3種
  for (const a of SPIRIT_ASH_LIST) {
    writeJson(path.join(BUILD_BP, "items", `${a.shortId}.json`), {
      format_version: "1.21.90",
      "minecraft:item": {
        description: {
          identifier: a.itemId,
          menu_category: { category: "items" },
        },
        components: {
          "minecraft:display_name": { value: `item.${a.itemId}.name` },
          "minecraft:icon": `elden_${a.shortId}`,
          "minecraft:max_stack_size": 1,
          "minecraft:glint": true,
          "elden:spirit_ash_item": { spirit_id: a.id },
        },
      },
    });
  }

  // 拠点用祝福クラフトレシピ
  writeJson(path.join(BUILD_BP, "recipes", "site_of_grace_item.json"), {
    format_version: "1.21.0",
    "minecraft:recipe_shaped": {
      description: { identifier: "elden:site_of_grace_recipe" },
      tags: ["crafting_table"],
      pattern: [" G ", "GTG", " S "],
      key: {
        G: { item: "minecraft:gold_ingot" },
        T: { item: "minecraft:torch" },
        S: { item: "minecraft:stone_bricks" },
      },
      result: { item: "elden:site_of_grace_item", count: 1 },
    },
  });

  // ==========================================
  // 3. BP Blocks (Custom Components V2: 1.21.90)
  // ==========================================
  writeJson(path.join(BUILD_BP, "blocks", "site_of_grace.json"), {
    format_version: "1.21.90",
    "minecraft:block": {
      description: {
        identifier: "elden:site_of_grace",
        menu_category: {
          category: "items",
          group: "minecraft:itemGroup.name.items",
        },
      },
      components: {
        "minecraft:geometry": "geometry.elden_site_of_grace",
        "minecraft:material_instances": {
          "*": {
            texture: "elden_site_of_grace",
            render_method: "alpha_test",
          },
        },
        "minecraft:light_emission": 15,
        "minecraft:light_dampening": 0,
        "minecraft:destructible_by_mining": { seconds_to_destroy: 1.2 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 50.0 },
        "minecraft:collision_box": { origin: [-5, 0, -5], size: [10, 12, 10] },
        "minecraft:selection_box": { origin: [-6, 0, -6], size: [12, 14, 12] },
        "elden:site_of_grace": {},
      },
    },
  });

  const altarDefs = [
    { id: "altar_tree_sentinel", tex: "elden_altar_tree_sentinel", bossId: "elden:tree_sentinel" },
    { id: "altar_margit", tex: "elden_altar_margit", bossId: "elden:margit" },
    { id: "altar_radahn", tex: "elden_altar_radahn", bossId: "elden:radahn" },
    { id: "altar_mohg", tex: "elden_altar_mohg", bossId: "elden:mohg" },
    { id: "altar_godfrey", tex: "elden_altar_godfrey", bossId: "elden:godfrey" },
    { id: "altar_maliketh", tex: "elden_altar_maliketh", bossId: "elden:maliketh" },
    { id: "altar_placidusax", tex: "elden_altar_placidusax", bossId: "elden:placidusax" },
    { id: "altar_malenia", tex: "elden_altar_malenia", bossId: "elden:malenia" },
    { id: "altar_elden_beast", tex: "elden_altar_elden_beast", bossId: "elden:elden_beast" },
  ];

  for (const altar of altarDefs) {
    writeJson(path.join(BUILD_BP, "blocks", `${altar.id}.json`), {
      format_version: "1.21.90",
      "minecraft:block": {
        description: {
          identifier: `elden:${altar.id}`,
          menu_category: { category: "items" },
        },
        components: {
          "minecraft:geometry": "geometry.elden_boss_altar",
          "minecraft:material_instances": {
            "*": {
              texture: altar.tex,
              render_method: "opaque",
            },
          },
          "minecraft:light_emission": 11,
          "minecraft:light_dampening": 0,
          "minecraft:destructible_by_mining": false,
          "minecraft:destructible_by_explosion": { explosion_resistance: 9999.0 },
          "minecraft:collision_box": { origin: [-7, 0, -7], size: [14, 16, 14] },
          "minecraft:selection_box": { origin: [-7, 0, -7], size: [14, 22, 14] },
          "elden:boss_altar": {
            boss_id: altar.bossId,
          },
        },
      },
    });
  }

  // ==========================================
  // 4. BP Entities (雑魚9種 + ボス9体 + 落とし物) & Spawn Rules
  // ==========================================
  for (const mob of Object.values(ELDEN_MOBS)) {
    const components = {
      "minecraft:type_family": {
        family: mob.isBoss
          ? ["elden_boss", "elden_mob", "monster", "mob"]
          : ["elden_minion", "elden_mob", "monster", "mob"],
      },
      "minecraft:health": { value: mob.maxHealth, max: mob.maxHealth },
      "minecraft:collision_box": { width: mob.collisionWidth, height: mob.collisionHeight },
      "minecraft:scale": { value: mob.scale },
      "minecraft:movement": { value: mob.moveSpeed },
      "minecraft:navigation.walk": { can_path_over_water: true, avoid_water: false },
      "minecraft:movement.basic": {},
      "minecraft:jump.static": {},
      "minecraft:can_climb": {},
      "minecraft:attack": { damage: mob.attackDamage },
      "minecraft:follow_range": { value: mob.isBoss ? 52 : 28, max: mob.isBoss ? 64 : 36 },
      "minecraft:physics": {},
      "minecraft:pushable": { is_pushable: !mob.isBoss, is_pushable_by_piston: !mob.isBoss },
      "minecraft:hurt_on_condition": {
        damage_conditions: [
          { filters: { test: "in_lava", subject: "self", value: true }, cause: "lava", damage_per_tick: 0 },
        ],
      },
      "minecraft:knockback_resistance": { value: mob.isBoss ? 0.85 : 0.35 },
      "minecraft:behavior.float": { priority: 0 },
      "minecraft:behavior.melee_attack": {
        priority: 2,
        speed_multiplier: 1.15,
        track_target: true,
      },
      "minecraft:behavior.nearest_attackable_target": {
        priority: 1,
        must_see: false,
        reselect_targets: true,
        entity_types: [
          {
            filters: { test: "is_family", subject: "other", value: "player" },
            max_dist: mob.isBoss ? 48 : 24,
          },
        ],
      },
      "minecraft:behavior.random_stroll": { priority: 5, speed_multiplier: 0.7 },
      "minecraft:behavior.look_at_player": { priority: 6, look_distance: 12 },
      "minecraft:nameable": {},
    };

    if (mob.isBoss) {
      components["minecraft:boss"] = {
        name: mob.nameJa,
        hud_range: 56,
        should_darken_sky: mob.shortId !== "margit" && mob.shortId !== "tree_sentinel",
      };
      components["minecraft:fire_immune"] = {};
      components["minecraft:persistent"] = {};
    } else {
      components["minecraft:despawn"] = { despawn_from_distance: {} };
    }

    writeJson(path.join(BUILD_BP, "entities", `${mob.shortId}.json`), {
      format_version: "1.21.0",
      "minecraft:entity": {
        description: {
          identifier: mob.id,
          is_spawnable: true,
          is_summonable: true,
          is_experimental: false,
        },
        components,
      },
    });
  }

  writeJson(path.join(BUILD_BP, "entities", "lost_runes.json"), {
    format_version: "1.21.0",
    "minecraft:entity": {
      description: {
        identifier: "elden:lost_runes",
        is_spawnable: false,
        is_summonable: true,
        is_experimental: false,
      },
      components: {
        "minecraft:type_family": { family: ["elden_marker", "inanimate"] },
        "minecraft:health": { value: 9999, max: 9999 },
        "minecraft:damage_sensor": {
          triggers: { cause: "all", deals_damage: "no" },
        },
        "minecraft:collision_box": { width: 0.8, height: 1.6 },
        "minecraft:physics": { has_gravity: false, has_collision: false },
        "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
        "minecraft:persistent": {},
        "minecraft:nameable": { always_show: true },
      },
    },
  });

  // === v4.0 NPC 8体 ===
  for (const npc of ELDEN_NPCS) {
    const isJar = npc.shortId === "npc_alexander";
    writeJson(path.join(BUILD_BP, "entities", `${npc.shortId}.json`), {
      format_version: "1.21.0",
      "minecraft:entity": {
        description: {
          identifier: npc.id,
          is_spawnable: true,
          is_summonable: true,
          is_experimental: false,
        },
        components: {
          "minecraft:type_family": { family: ["elden_npc", "npc"] },
          "minecraft:health": { value: 9999, max: 9999 },
          "minecraft:damage_sensor": {
            triggers: { cause: "all", deals_damage: "no" },
          },
          "minecraft:collision_box": isJar
            ? { width: 1.0, height: 1.7 }
            : { width: 0.7, height: 1.95 },
          "minecraft:physics": {},
          "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
          "minecraft:knockback_resistance": { value: 1.0 },
          "minecraft:hurt_on_condition": {
            damage_conditions: [
              { filters: { test: "in_lava", subject: "self", value: true }, cause: "lava", damage_per_tick: 0 },
            ],
          },
          "minecraft:persistent": {},
          "minecraft:nameable": { always_show: true },
          "minecraft:behavior.look_at_player": { priority: 1, look_distance: 8 },
        },
      },
    });
  }

  // === v4.0 霊体 3種 ===
  for (const spirit of SPIRIT_ASH_LIST) {
    const isWolf = spirit.id === "wolves";
    writeJson(path.join(BUILD_BP, "entities", `${spirit.entityShortId}.json`), {
      format_version: "1.21.0",
      "minecraft:entity": {
        description: {
          identifier: spirit.entityId,
          is_spawnable: true,
          is_summonable: true,
          is_experimental: false,
        },
        components: {
          "minecraft:type_family": { family: ["elden_spirit", "mob"] },
          "minecraft:health": { value: spirit.baseHp, max: spirit.baseHp },
          "minecraft:collision_box": isWolf
            ? { width: 0.7, height: 0.9 }
            : { width: 0.72, height: 2.05 },
          "minecraft:movement": { value: isWolf ? 0.36 : spirit.id === "tiche" ? 0.35 : 0.29 },
          "minecraft:navigation.walk": { can_path_over_water: true, avoid_water: false },
          "minecraft:movement.basic": {},
          "minecraft:jump.static": {},
          "minecraft:can_climb": {},
          "minecraft:attack": { damage: spirit.baseDamage },
          "minecraft:follow_range": { value: 32, max: 40 },
          "minecraft:physics": {},
          "minecraft:pushable": { is_pushable: true, is_pushable_by_piston: true },
          "minecraft:knockback_resistance": { value: 0.35 },
          "minecraft:hurt_on_condition": {
            damage_conditions: [
              { filters: { test: "in_lava", subject: "self", value: true }, cause: "lava", damage_per_tick: 0 },
            ],
          },
          "minecraft:behavior.float": { priority: 0 },
          "minecraft:behavior.nearest_attackable_target": {
            priority: 1,
            must_see: false,
            reselect_targets: true,
            entity_types: [
              {
                filters: {
                  all_of: [
                    { test: "is_family", subject: "other", value: "monster" },
                    { test: "is_family", subject: "other", operator: "!=", value: "player" },
                    { test: "is_family", subject: "other", operator: "!=", value: "elden_spirit" },
                  ],
                },
                max_dist: 24,
              },
            ],
          },
          "minecraft:behavior.melee_attack": {
            priority: 2,
            speed_multiplier: 1.2,
            track_target: true,
          },
          "minecraft:behavior.random_stroll": { priority: 5, speed_multiplier: 0.7 },
          "minecraft:behavior.look_at_player": { priority: 6, look_distance: 10 },
          "minecraft:nameable": {},
        },
      },
    });
  }

  // === v4.0 霊馬トレント ===
  writeJson(path.join(BUILD_BP, "entities", "torrent.json"), {
    format_version: "1.21.0",
    "minecraft:entity": {
      description: {
        identifier: "elden:torrent",
        is_spawnable: true,
        is_summonable: true,
        is_experimental: false,
      },
      components: {
        "minecraft:type_family": { family: ["elden_torrent", "horse"] },
        "minecraft:health": { value: 120, max: 120 },
        "minecraft:collision_box": { width: 1.3, height: 1.6 },
        "minecraft:physics": {},
        "minecraft:pushable": { is_pushable: true, is_pushable_by_piston: true },
        "minecraft:movement": { value: 0.42 },
        "minecraft:movement.basic": {},
        "minecraft:navigation.walk": { can_path_over_water: true, avoid_water: false },
        "minecraft:jump.static": {},
        "minecraft:is_tamed": {},
        "minecraft:is_saddled": {},
        "minecraft:input_ground_controlled": {},
        "minecraft:horse.jump_strength": { value: 0.9 },
        "minecraft:can_power_jump": {},
        "minecraft:rideable": {
          seat_count: 1,
          family_types: ["player"],
          interact_text: "action.interact.ride.horse",
          seats: { position: [0.0, 1.15, -0.1] },
        },
        "minecraft:damage_sensor": {
          triggers: [{ cause: "fall", damage_multiplier: 0.1 }],
        },
        "minecraft:behavior.float": { priority: 0 },
        "minecraft:behavior.look_at_player": { priority: 3, look_distance: 8 },
        "minecraft:nameable": {},
      },
    },
  });

  // 雑魚 15 種の自然スポーンルール
  const spawnSpecs = [
    {
      id: "elden:banished_knight",
      file: "banished_knight.json",
      weight: 16,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "plains" },
        { test: "has_biome_tag", operator: "==", value: "meadow" },
      ],
    },
    {
      id: "elden:omenkiller",
      file: "omenkiller.json",
      weight: 12,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "forest" },
        { test: "has_biome_tag", operator: "==", value: "roofed" },
      ],
    },
    {
      id: "elden:cleanrot_knight",
      file: "cleanrot_knight.json",
      weight: 14,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "swamp" },
        { test: "has_biome_tag", operator: "==", value: "mangrove_swamp" },
      ],
    },
    {
      id: "elden:crucible_knight",
      file: "crucible_knight.json",
      weight: 7,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "taiga" },
        { test: "has_biome_tag", operator: "==", value: "savanna" },
      ],
    },
    {
      id: "elden:albinauric",
      file: "albinauric.json",
      weight: 14,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "swamp" },
        { test: "has_biome_tag", operator: "==", value: "river" },
      ],
    },
    {
      id: "elden:godrick_soldier",
      file: "godrick_soldier.json",
      weight: 22,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "plains" },
        { test: "has_biome_tag", operator: "==", value: "forest" },
      ],
    },
    {
      id: "elden:glintstone_sorcerer",
      file: "glintstone_sorcerer.json",
      weight: 12,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "taiga" },
        { test: "has_biome_tag", operator: "==", value: "birch" },
      ],
    },
    {
      id: "elden:black_knife_assassin",
      file: "black_knife_assassin.json",
      weight: 8,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "roofed" },
        { test: "has_biome_tag", operator: "==", value: "taiga" },
      ],
    },
    {
      id: "elden:living_jar",
      file: "living_jar.json",
      weight: 12,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "meadow" },
        { test: "has_biome_tag", operator: "==", value: "plains" },
      ],
    },
    {
      id: "elden:godskin_apostle",
      file: "godskin_apostle.json",
      weight: 6,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "savanna" },
        { test: "has_biome_tag", operator: "==", value: "desert" },
      ],
    },
    {
      id: "elden:nights_cavalry",
      file: "nights_cavalry.json",
      weight: 7,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "plains" },
        { test: "has_biome_tag", operator: "==", value: "forest" },
      ],
    },
    {
      id: "elden:troll",
      file: "troll.json",
      weight: 8,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "taiga" },
        { test: "has_biome_tag", operator: "==", value: "extreme_hills" },
      ],
    },
    {
      id: "elden:sanguine_noble",
      file: "sanguine_noble.json",
      weight: 9,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "swamp" },
        { test: "has_biome_tag", operator: "==", value: "roofed" },
      ],
    },
    {
      id: "elden:imp",
      file: "imp.json",
      weight: 15,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "forest" },
        { test: "has_biome_tag", operator: "==", value: "taiga" },
      ],
    },
    {
      id: "elden:kindred_of_rot",
      file: "kindred_of_rot.json",
      weight: 11,
      biomes: [
        { test: "has_biome_tag", operator: "==", value: "swamp" },
        { test: "has_biome_tag", operator: "==", value: "mangrove_swamp" },
      ],
    },
  ];

  for (const sp of spawnSpecs) {
    writeJson(path.join(BUILD_BP, "spawn_rules", sp.file), {
      format_version: "1.8.0",
      "minecraft:spawn_rules": {
        description: {
          identifier: sp.id,
          population_control: "monster",
        },
        conditions: [
          {
            "minecraft:spawns_on_surface": {},
            "minecraft:brightness_filter": { min: 0, max: 7, adjust_for_weather: true },
            "minecraft:difficulty_filter": { min: "easy", max: "hard" },
            "minecraft:weight": { default: sp.weight },
            "minecraft:herd": { min_size: 1, max_size: 1 },
            "minecraft:biome_filter": { any_of: sp.biomes },
          },
        ],
      },
    });
  }

  // ==========================================
  // 5. RP Textures, Geometry, Animations, Attachables, Entities
  // ==========================================
  for (const [name, buf] of Object.entries(generateItemTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "items", name), buf);
  }
  for (const [name, buf] of Object.entries(generateWeapon3DTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "models", "weapons", name), buf);
  }
  for (const [name, buf] of Object.entries(generateArmorLayerTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "models", "armor", name), buf);
  }
  for (const [name, buf] of Object.entries(generateBlockTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "blocks", name), buf);
  }
  for (const [name, buf] of Object.entries(generateEntityTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "entity", name), buf);
  }
  for (const [name, buf] of Object.entries(generateParticleTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "particle", name), buf);
  }
  for (const [name, buf] of Object.entries(generateUiTextures())) {
    writeBin(path.join(BUILD_RP, "textures", "ui", name), buf);
  }

  // item_texture.json & terrain_texture.json
  const itemTextureData = {
    elden_flask_crimson: { textures: "textures/items/flask_crimson" },
    elden_grace_guidance: { textures: "textures/items/grace_guidance" },
    elden_golden_seed: { textures: "textures/items/golden_seed" },
    elden_site_of_grace_item: { textures: "textures/items/site_of_grace_item" },
    elden_remembrance: { textures: "textures/items/elden_remembrance" },
    elden_smithing_stone: { textures: "textures/items/smithing_stone" },
    elden_torrent_whistle: { textures: "textures/items/torrent_whistle" },
    elden_spirit_bell: { textures: "textures/items/spirit_bell" },
    elden_talisman_pouch: { textures: "textures/items/talisman_pouch" },
  };
  for (const w of WEAPON_LIST) {
    itemTextureData[`elden_${w.shortId}`] = { textures: `textures/items/${w.shortId}` };
  }
  for (const armor of ARMOR_ITEM_LIST) {
    itemTextureData[`elden_${armor.shortId}`] = { textures: `textures/items/${armor.shortId}` };
  }
  for (const r of CONSUMABLE_RUNES) {
    itemTextureData[`elden_${r.shortId}`] = { textures: `textures/items/${r.shortId}` };
  }
  for (const t of TALISMAN_LIST) {
    itemTextureData[`elden_${t.shortId}`] = { textures: `textures/items/${t.shortId}` };
  }
  for (const s of INCANTATION_SCROLLS) {
    itemTextureData[`elden_${s.shortId}`] = { textures: `textures/items/${s.shortId}` };
  }
  for (const a of SPIRIT_ASH_LIST) {
    itemTextureData[`elden_${a.shortId}`] = { textures: `textures/items/${a.shortId}` };
  }
  writeJson(path.join(BUILD_RP, "textures", "item_texture.json"), {
    resource_pack_name: "elden_craft",
    texture_name: "atlas.items",
    texture_data: itemTextureData,
  });

  writeJson(path.join(BUILD_RP, "textures", "terrain_texture.json"), {
    resource_pack_name: "elden_craft",
    texture_name: "atlas.terrain",
    padding: 8,
    num_mip_levels: 4,
    texture_data: {
      elden_site_of_grace: { textures: "textures/blocks/site_of_grace" },
      elden_altar_tree_sentinel: { textures: "textures/blocks/altar_tree_sentinel" },
      elden_altar_margit: { textures: "textures/blocks/altar_margit" },
      elden_altar_radahn: { textures: "textures/blocks/altar_radahn" },
      elden_altar_mohg: { textures: "textures/blocks/altar_mohg" },
      elden_altar_godfrey: { textures: "textures/blocks/altar_godfrey" },
      elden_altar_maliketh: { textures: "textures/blocks/altar_maliketh" },
      elden_altar_placidusax: { textures: "textures/blocks/altar_placidusax" },
      elden_altar_malenia: { textures: "textures/blocks/altar_malenia" },
      elden_altar_elden_beast: { textures: "textures/blocks/altar_elden_beast" },
    },
  });

  // Models
  for (const [name, geo] of Object.entries(buildWeaponGeometries())) {
    writeJson(path.join(BUILD_RP, "models", "entity", "weapons", name), geo);
  }
  for (const [name, geo] of Object.entries(buildArmorGeometries())) {
    writeJson(path.join(BUILD_RP, "models", "entity", "armor", name), geo);
  }
  for (const [name, geo] of Object.entries(buildEntityGeometries())) {
    writeJson(path.join(BUILD_RP, "models", "entity", name), geo);
  }
  for (const [name, geo] of Object.entries(buildBlockGeometries())) {
    writeJson(path.join(BUILD_RP, "models", "blocks", name), geo);
  }

  // Animations / Controllers / Render Controllers
  const { animations, animationControllers, renderControllers } = buildWeaponAnimationsAndControllers();
  for (const [name, obj] of Object.entries(animations)) {
    writeJson(path.join(BUILD_RP, "animations", name), obj);
  }
  for (const [name, obj] of Object.entries(animationControllers)) {
    writeJson(path.join(BUILD_RP, "animation_controllers", name), obj);
  }
  for (const [name, obj] of Object.entries(renderControllers)) {
    writeJson(path.join(BUILD_RP, "render_controllers", name), obj);
  }

  // Attachables (3D Weapons: 24種)
  for (const w of WEAPON_LIST) {
    writeJson(path.join(BUILD_RP, "attachables", `${w.shortId}.json`), {
      format_version: "1.10.0",
      "minecraft:attachable": {
        description: {
          identifier: w.id,
          materials: {
            default: "entity_alphatest",
            enchanted: "entity_alphatest_glint",
          },
          textures: {
            default: `textures/models/weapons/${w.shortId}_3d`,
            enchanted: "textures/misc/enchanted_item_glint",
          },
          geometry: {
            default: `geometry.elden_${w.shortId}`,
          },
          animations: {
            hold_third: "animation.elden_weapon.hold_third_person",
            hold_first: "animation.elden_weapon.hold_first_person",
            swing_first: "animation.elden_weapon.swing_first_person",
            holding: "controller.animation.elden_weapon.hold",
          },
          scripts: {
            animate: ["holding"],
          },
          render_controllers: ["controller.render.item_default"],
        },
      },
    });
  }

  // Attachables (Armor: 24種)
  for (const armor of ARMOR_ITEM_LIST) {
    const isHelmet = armor.slotKind === "helmet";
    const isLeggings = armor.slotKind === "leggings";
    const texPath = isHelmet
      ? `textures/models/armor/${armor.setId}_helmet_3d`
      : isLeggings
        ? `textures/models/armor/${armor.setId}_layer_2`
        : `textures/models/armor/${armor.setId}_layer_1`;
    const geoId = isHelmet
      ? `geometry.elden_${armor.setId}_helmet`
      : `geometry.humanoid.armor.${armor.slotKind}`;

    writeJson(path.join(BUILD_RP, "attachables", `${armor.shortId}.json`), {
      format_version: "1.10.0",
      "minecraft:attachable": {
        description: {
          identifier: armor.id,
          materials: {
            default: "armor",
            enchanted: "armor_enchanted",
          },
          textures: {
            default: texPath,
            enchanted: "textures/misc/enchanted_item_glint",
          },
          geometry: {
            default: geoId,
          },
          render_controllers: ["controller.render.armor"],
        },
      },
    });
  }

  // RP Entities (雑魚15種 + ボス9体 + NPC8体 + 霊体3種 + トレント + 落とし物)
  const eggColorMap = {
    banished_knight: { base: "#5e6773", overlay: "#c8b688" },
    omenkiller: { base: "#362621", overlay: "#b85024" },
    cleanrot_knight: { base: "#bfa040", overlay: "#8a1c26" },
    crucible_knight: { base: "#8a4222", overlay: "#d98b48" },
    albinauric: { base: "#9faab5", overlay: "#3b4a5e" },
    godrick_soldier: { base: "#3e593b", overlay: "#d9b348" },
    glintstone_sorcerer: { base: "#1d274d", overlay: "#4de8ff" },
    black_knife_assassin: { base: "#1f222b", overlay: "#ff3333" },
    living_jar: { base: "#8c5e3c", overlay: "#b01f26" },
    godskin_apostle: { base: "#d9c8b4", overlay: "#141418" },
    nights_cavalry: { base: "#14161c", overlay: "#596070" },
    troll: { base: "#5c524a", overlay: "#ff9922" },
    sanguine_noble: { base: "#7a101b", overlay: "#d9a941" },
    imp: { base: "#69706a", overlay: "#75ffaa" },
    kindred_of_rot: { base: "#c4b6a1", overlay: "#d95e42" },
    tree_sentinel: { base: "#b58b2c", overlay: "#fff0a8" },
    margit: { base: "#5c4f44", overlay: "#f2c44e" },
    radahn: { base: "#2e262e", overlay: "#d92121" },
    mohg: { base: "#5e0c14", overlay: "#d9a941" },
    godfrey: { base: "#d9b354", overlay: "#dceeff" },
    maliketh: { base: "#171419", overlay: "#c91c22" },
    placidusax: { base: "#594c40", overlay: "#ff4733" },
    malenia: { base: "#9e1c24", overlay: "#f5d76e" },
    elden_beast: { base: "#101b3d", overlay: "#ffdf70" },
  };

  for (const mob of Object.values(ELDEN_MOBS)) {
    const isBeast = mob.shortId === "elden_beast";
    const isPlacidusax = mob.shortId === "placidusax";
    const isQuadruped =
      mob.shortId === "tree_sentinel" ||
      mob.shortId === "radahn" ||
      mob.shortId === "nights_cavalry";
    const isWinged = mob.shortId === "mohg" || mob.shortId === "malenia";
    const eggColors = eggColorMap[mob.shortId] ?? { base: "#444444", overlay: "#d4a848" };
    const anims = isBeast
      ? {
          float: "animation.elden_beast.float",
          attack: "animation.elden_mob.attack",
        }
      : isPlacidusax
        ? {
            walk: "animation.elden_quadruped.walk",
            idle: "animation.elden_placidusax.idle",
            move: "controller.animation.elden_quadruped.move",
          }
        : isQuadruped
          ? {
              walk: "animation.elden_quadruped.walk",
              attack: "animation.elden_mob.attack",
              move: "controller.animation.elden_mob.move",
            }
          : isWinged
            ? {
                walk: "animation.elden_mob.walk",
                attack: "animation.elden_mob.attack",
                flap: "animation.elden_winged.flap",
                move: "controller.animation.elden_mob.move",
              }
            : {
                walk: "animation.elden_mob.walk",
                attack: "animation.elden_mob.attack",
                move: "controller.animation.elden_mob.move",
              };

    const animateList = isBeast
      ? ["float"]
      : isPlacidusax
        ? ["idle", "move"]
        : isWinged
          ? ["flap", "move"]
          : ["move"];

    writeJson(path.join(BUILD_RP, "entity", `${mob.shortId}.entity.json`), {
      format_version: "1.10.0",
      "minecraft:client_entity": {
        description: {
          identifier: mob.id,
          materials: { default: isBeast ? "entity_emissive" : "entity_alphatest" },
          textures: { default: `textures/entity/${mob.shortId}` },
          geometry: { default: `geometry.elden_${mob.shortId}` },
          animations: anims,
          scripts: {
            animate: animateList,
          },
          render_controllers: ["controller.render.elden_entity"],
          spawn_egg: {
            base_color: eggColors.base,
            overlay_color: eggColors.overlay,
          },
        },
      },
    });
  }

  writeJson(path.join(BUILD_RP, "entity", "lost_runes.entity.json"), {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier: "elden:lost_runes",
        materials: { default: "entity_emissive" },
        textures: { default: "textures/entity/lost_runes" },
        geometry: { default: "geometry.elden_lost_runes" },
        animations: { spin: "animation.elden_lost_runes.spin" },
        scripts: { animate: ["spin"] },
        render_controllers: ["controller.render.elden_entity"],
      },
    },
  });

  // RP Entities: NPC 8体
  const npcEggColors = {
    npc_melina: { base: "#4a362c", overlay: "#d9b45a" },
    npc_hewg: { base: "#5c4433", overlay: "#9e8268" },
    npc_roderika: { base: "#9e222b", overlay: "#f2d06b" },
    npc_twin_maidens: { base: "#2b252c", overlay: "#d9b44a" },
    npc_gideon: { base: "#3a3e47", overlay: "#c9b478" },
    npc_ranni: { base: "#e6eff8", overlay: "#7ce8ff" },
    npc_alexander: { base: "#9c6b46", overlay: "#b5212b" },
    npc_kale: { base: "#9e242a", overlay: "#e6d8c3" },
  };
  for (const npc of ELDEN_NPCS) {
    const ec = npcEggColors[npc.shortId] ?? { base: "#555555", overlay: "#d9b44a" };
    writeJson(path.join(BUILD_RP, "entity", `${npc.shortId}.entity.json`), {
      format_version: "1.10.0",
      "minecraft:client_entity": {
        description: {
          identifier: npc.id,
          materials: { default: "entity_alphatest" },
          textures: { default: `textures/entity/${npc.shortId}` },
          geometry: { default: `geometry.elden_${npc.shortId}` },
          animations: {
            walk: "animation.elden_mob.walk",
            attack: "animation.elden_mob.attack",
            move: "controller.animation.elden_mob.move",
          },
          scripts: { animate: ["move"] },
          render_controllers: ["controller.render.elden_entity"],
          spawn_egg: { base_color: ec.base, overlay_color: ec.overlay },
        },
      },
    });
  }

  // RP Entities: 霊体 3種 (entity_emissive)
  for (const spirit of SPIRIT_ASH_LIST) {
    const isWolf = spirit.id === "wolves";
    writeJson(path.join(BUILD_RP, "entity", `${spirit.entityShortId}.entity.json`), {
      format_version: "1.10.0",
      "minecraft:client_entity": {
        description: {
          identifier: spirit.entityId,
          materials: { default: "entity_emissive" },
          textures: { default: `textures/entity/${spirit.entityShortId}` },
          geometry: { default: `geometry.elden_${spirit.entityShortId}` },
          animations: isWolf
            ? {
                walk: "animation.elden_quadruped.walk",
                move: "controller.animation.elden_quadruped.move",
              }
            : {
                walk: "animation.elden_mob.walk",
                attack: "animation.elden_mob.attack",
                move: "controller.animation.elden_mob.move",
              },
          scripts: { animate: ["move"] },
          render_controllers: ["controller.render.elden_entity"],
          spawn_egg: { base_color: "#4d88a8", overlay_color: "#c8f4ff" },
        },
      },
    });
  }

  // RP Entity: 霊馬トレント
  writeJson(path.join(BUILD_RP, "entity", "torrent.entity.json"), {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier: "elden:torrent",
        materials: { default: "entity_alphatest" },
        textures: { default: "textures/entity/torrent" },
        geometry: { default: "geometry.elden_torrent" },
        animations: {
          walk: "animation.elden_quadruped.walk",
          move: "controller.animation.elden_quadruped.move",
        },
        scripts: { animate: ["move"] },
        render_controllers: ["controller.render.elden_entity"],
        spawn_egg: { base_color: "#4a382c", overlay_color: "#8ceeff" },
      },
    },
  });

  // Particles (37種)
  for (const [name, p] of Object.entries(buildAllParticles())) {
    writeJson(path.join(BUILD_RP, "particles", name), p);
  }

  // UI & ロード画面 (progress_screen, ui_texture, _ui_defs, loading_messages)
  const { uiTexture, uiDefs, progressScreen, loadingMessages } = buildUiJsonFiles();
  writeJson(path.join(BUILD_RP, "textures", "ui_texture.json"), uiTexture);
  writeJson(path.join(BUILD_RP, "ui", "_ui_defs.json"), uiDefs);
  writeJson(path.join(BUILD_RP, "ui", "progress_screen.json"), progressScreen);
  writeJson(path.join(BUILD_RP, "texts", "loading_messages.json"), loadingMessages);

  // ==========================================
  // 6. Localization (ja_JP & en_US)
  // ==========================================
  const jaLines = [
    "pack.name=Elden Craft v4.0 - 狭間の地アドオン",
    "pack.description=全33種の3D武器・防具11シリーズ・15種雑魚＆9大ボス・8体のNPC・祈祷・タリスマン・遺灰・霊馬トレント＆円卓を追加する統合版アドオン",
    "item.elden:flask_crimson.name=§c緋雫の聖杯瓶",
    "item.elden:grace_guidance.name=§e祝福の導き",
    "item.elden:golden_seed.name=§6黄金の種子",
    "item.elden:site_of_grace_item.name=§e祝福の火種（設置用）",
    "item.elden:elden_remembrance.name=§6エルデの追憶",
    "item.elden:smithing_stone.name=§7鍛石",
    "item.elden:torrent_whistle.name=§b霊馬の指笛",
    "item.elden:spirit_bell.name=§b霊呼びの鈴",
    "item.elden:talisman_pouch.name=§dタリスマンポーチ",
    "tile.elden:site_of_grace.name=§e祝福",
    "tile.elden:altar_tree_sentinel.name=§6黄金樹の騎士の召喚台座",
    "tile.elden:altar_margit.name=§6忌み鬼の召喚台座",
    "tile.elden:altar_radahn.name=§5星砕きの召喚台座",
    "tile.elden:altar_mohg.name=§c血の君主の召喚台座",
    "tile.elden:altar_godfrey.name=§e最初の王の召喚台座",
    "tile.elden:altar_maliketh.name=§c黒き剣の召喚台座",
    "tile.elden:altar_placidusax.name=§6竜王の召喚台座",
    "tile.elden:altar_malenia.name=§c腐敗の女神の召喚台座",
    "tile.elden:altar_elden_beast.name=§e黄金律の召喚台座",
    "entity.elden:lost_runes.name=§e落としたルーン",
    "entity.elden:torrent.name=§b霊馬トレント",
  ];
  const enLines = [
    "pack.name=Elden Craft v4.0 Addon",
    "pack.description=Elden Ring inspired combat, 33 3D weapons, 11 armor sets, 15 mobs, 9 bosses, 8 NPCs, incantations, talismans, spirit ashes, Torrent, and Roundtable Hold for Bedrock Edition.",
    "item.elden:flask_crimson.name=§cFlask of Crimson Tears",
    "item.elden:grace_guidance.name=§eGuidance of Grace",
    "item.elden:golden_seed.name=§6Golden Seed",
    "item.elden:site_of_grace_item.name=§eSite of Grace",
    "item.elden:elden_remembrance.name=§6Elden Remembrance",
    "item.elden:smithing_stone.name=§7Smithing Stone",
    "item.elden:torrent_whistle.name=§bSpectral Steed Whistle",
    "item.elden:spirit_bell.name=§bSpirit Calling Bell",
    "item.elden:talisman_pouch.name=§dTalisman Pouch",
    "tile.elden:site_of_grace.name=§eSite of Grace",
    "tile.elden:altar_tree_sentinel.name=§6Altar of the Tree Sentinel",
    "tile.elden:altar_margit.name=§6Altar of the Fell Omen",
    "tile.elden:altar_radahn.name=§5Altar of the Starscourge",
    "tile.elden:altar_mohg.name=§cAltar of the Lord of Blood",
    "tile.elden:altar_godfrey.name=§eAltar of the First Elden Lord",
    "tile.elden:altar_maliketh.name=§cAltar of the Black Blade",
    "tile.elden:altar_placidusax.name=§6Altar of the Dragonlord",
    "tile.elden:altar_malenia.name=§cAltar of the Blade of Miquella",
    "tile.elden:altar_elden_beast.name=§eAltar of the Golden Order",
    "entity.elden:lost_runes.name=§eLost Runes",
    "entity.elden:torrent.name=§bTorrent, Spectral Steed",
  ];

  for (const w of WEAPON_LIST) {
    const color = w.rarityTier === 3 ? "§6" : w.rarityTier === 2 ? "§d" : "§b";
    jaLines.push(`item.${w.id}.name=${color}${w.nameJa}`);
    enLines.push(`item.${w.id}.name=${color}${w.nameEn}`);
  }
  for (const armor of ARMOR_ITEM_LIST) {
    const color = armor.rarity === 5 ? "§6" : "§b";
    jaLines.push(`item.${armor.id}.name=${color}${armor.nameJa}`);
    enLines.push(`item.${armor.id}.name=${color}${armor.nameEn}`);
  }
  for (const r of CONSUMABLE_RUNES) {
    jaLines.push(`item.${r.itemId}.name=§e${r.nameJa}`);
    enLines.push(`item.${r.itemId}.name=§e${r.nameEn}`);
  }
  for (const t of TALISMAN_LIST) {
    const color = t.rarity === 5 ? "§6" : "§d";
    jaLines.push(`item.${t.itemId}.name=${color}${t.nameJa}`);
    enLines.push(`item.${t.itemId}.name=${color}${t.nameEn}`);
  }
  for (const s of INCANTATION_SCROLLS) {
    jaLines.push(`item.${s.itemId}.name=§e${s.nameJa}`);
    enLines.push(`item.${s.itemId}.name=§e${s.nameEn}`);
  }
  for (const a of SPIRIT_ASH_LIST) {
    jaLines.push(`item.${a.itemId}.name=§b${a.nameJa}`);
    enLines.push(`item.${a.itemId}.name=§b${a.nameEn}`);
    jaLines.push(`entity.${a.entityId}.name=§b${a.nameJa}（霊体）`);
    enLines.push(`entity.${a.entityId}.name=§b${a.nameEn}`);
  }
  for (const mob of Object.values(ELDEN_MOBS)) {
    jaLines.push(`entity.${mob.id}.name=${mob.nameJa}`);
    enLines.push(`entity.${mob.id}.name=${mob.nameEn}`);
  }
  for (const npc of ELDEN_NPCS) {
    jaLines.push(`entity.${npc.id}.name=§e${npc.nameJa}`);
    enLines.push(`entity.${npc.id}.name=§e${npc.nameEn}`);
  }

  writeText(path.join(BUILD_RP, "texts", "ja_JP.lang"), jaLines.join("\n") + "\n");
  writeText(path.join(BUILD_RP, "texts", "en_US.lang"), enLines.join("\n") + "\n");
  writeJson(path.join(BUILD_RP, "texts", "languages.json"), ["ja_JP", "en_US"]);

  // ==========================================
  // 7. assets_override/ 反映 (Blockbench 等)
  // ==========================================
  ensureDir(path.join(OVERRIDE_DIR, "RP"));
  ensureDir(path.join(OVERRIDE_DIR, "BP"));
  const overRP = copyDirMerge(path.join(OVERRIDE_DIR, "RP"), BUILD_RP);
  const overBP = copyDirMerge(path.join(OVERRIDE_DIR, "BP"), BUILD_BP);

  return { overRP, overBP };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const res = generateAllAssets();
  console.log(`[generate_assets] BP/RP assets generated. overrides(RP=${res.overRP}, BP=${res.overBP})`);
}
