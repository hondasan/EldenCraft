import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { WEAPON_LIST } from "../src/definitions/weapons.ts";
import { ARMOR_SET_LIST, ARMOR_ITEM_LIST } from "../src/definitions/armors.ts";
import { MINION_LIST, BOSS_LIST } from "../src/definitions/mobs.ts";
import { INCANTATION_LIST, INCANTATION_SCROLLS } from "../src/definitions/incantations.ts";
import { TALISMAN_LIST } from "../src/definitions/talismans.ts";
import { CONSUMABLE_RUNES, SPIRIT_ASH_LIST, ELDEN_NPCS } from "../src/definitions/items.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUILD_DIR = path.join(ROOT, "build");
const BUILD_BP = path.join(BUILD_DIR, "BP");
const BUILD_RP = path.join(BUILD_DIR, "RP");
const DIST_MCADDON = path.join(ROOT, "dist", "EldenCraft.mcaddon");
const MAIN_TS = path.join(ROOT, "src", "scripts", "main.ts");

const errors = [];
const warnings = [];
let checksPassed = 0;

function pass() {
  checksPassed++;
}

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function walkFiles(dir, extFilter = null) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extFilter));
    } else if (entry.isFile()) {
      if (!extFilter || extFilter(entry.name)) {
        results.push(full);
      }
    }
  }
  return results.sort();
}

function rel(p) {
  return path.relative(ROOT, p);
}

function compareSemverTuple(actual, expected) {
  if (!Array.isArray(actual) || actual.length < 3) return -1;
  for (let i = 0; i < 3; i++) {
    const a = Number(actual[i]);
    const e = Number(expected[i]);
    if (!Number.isFinite(a)) return -1;
    if (a > e) return 1;
    if (a < e) return -1;
  }
  return 0;
}

function isExactTuple(actual, expected) {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    expected.every((v, idx) => Number(actual[idx]) === v)
  );
}

function hasKeyRecursive(obj, targetKey) {
  if (!obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => hasKeyRecursive(item, targetKey));
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k === targetKey) return true;
    if (hasKeyRecursive(v, targetKey)) return true;
  }
  return false;
}

function resolveRpTextureFile(texPath) {
  const clean = texPath.replace(/\\/g, "/");
  const candidates =
    clean.endsWith(".png") || clean.endsWith(".tga")
      ? [path.join(BUILD_RP, clean)]
      : [path.join(BUILD_RP, `${clean}.png`), path.join(BUILD_RP, `${clean}.tga`)];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function extractTexturePaths(entry) {
  if (typeof entry === "string") return [entry];
  if (Array.isArray(entry)) return entry.flatMap(extractTexturePaths);
  if (entry && typeof entry === "object") {
    if (
      typeof entry.textures === "string" ||
      Array.isArray(entry.textures) ||
      (entry.textures && typeof entry.textures === "object")
    ) {
      return extractTexturePaths(entry.textures);
    }
    if (typeof entry.path === "string") return [entry.path];
  }
  return [];
}

function validatePngFile(filePath) {
  if (!fs.existsSync(filePath)) {
    fail(`Missing PNG file: ${rel(filePath)}`);
    return null;
  }
  const buf = fs.readFileSync(filePath);
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    fail(`PNG signature invalid: ${rel(filePath)}`);
    return null;
  }

  let offset = 8;
  let chunkIndex = 0;
  let sawIhdr = false;
  let sawIend = false;
  let width = 0;
  let height = 0;

  while (offset < buf.length) {
    if (offset + 12 > buf.length) {
      fail(`PNG truncated chunk header at offset ${offset}: ${rel(filePath)}`);
      return null;
    }
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const nextOffset = offset + 12 + len;
    if (nextOffset > buf.length) {
      fail(`PNG chunk '${type}' length (${len}) exceeds EOF: ${rel(filePath)}`);
      return null;
    }

    if (chunkIndex === 0) {
      if (type !== "IHDR" || len !== 13) {
        fail(`PNG first chunk must be 13-byte IHDR (got ${type}, len=${len}): ${rel(filePath)}`);
        return null;
      }
      width = buf.readUInt32BE(offset + 8);
      height = buf.readUInt32BE(offset + 12);
      if (width === 0 || height === 0) {
        fail(`PNG invalid dimensions ${width}x${height}: ${rel(filePath)}`);
        return null;
      }
      sawIhdr = true;
    }

    if (type === "IEND") {
      if (len !== 0) {
        fail(`PNG IEND chunk must have length 0 (got ${len}): ${rel(filePath)}`);
        return null;
      }
      sawIend = true;
      if (nextOffset !== buf.length) {
        fail(`PNG contains trailing bytes after IEND: ${rel(filePath)}`);
        return null;
      }
    }

    offset = nextOffset;
    chunkIndex++;
  }

  if (!sawIhdr || !sawIend) {
    fail(`PNG missing IHDR or IEND chunk (IHDR=${sawIhdr}, IEND=${sawIend}): ${rel(filePath)}`);
    return null;
  }
  pass();
  return { width, height };
}

function parseLangFile(filePath) {
  const map = new Map();
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    map.set(key, val);
  }
  return map;
}

function extractAnimateNames(animateList) {
  const names = [];
  if (!Array.isArray(animateList)) return names;
  for (const entry of animateList) {
    if (typeof entry === "string") {
      names.push(entry);
    } else if (entry && typeof entry === "object") {
      names.push(...Object.keys(entry));
    }
  }
  return names;
}

function extractRenderControllerName(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    return Object.keys(entry)[0] ?? null;
  }
  return null;
}

// ==================================================
// 1. 必須ディレクトリ・ファイル存在確認
// ==================================================
for (const [label, target, isDir] of [
  ["build/BP", BUILD_BP, true],
  ["build/RP", BUILD_RP, true],
  ["dist/EldenCraft.mcaddon", DIST_MCADDON, false],
]) {
  if (!fs.existsSync(target)) {
    fail(`Missing required ${isDir ? "directory" : "file"}: ${label}`);
  } else {
    const stat = fs.statSync(target);
    if (isDir ? !stat.isDirectory() : !stat.isFile()) {
      fail(`Expected ${isDir ? "directory" : "file"} at ${label}`);
    } else {
      pass();
    }
  }
}

// ==================================================
// 2. build/BP & build/RP 配下の全 JSON 構文パース検証
// ==================================================
const jsonCache = new Map();
const bpJsonFiles = walkFiles(BUILD_BP, (n) => n.endsWith(".json"));
const rpJsonFiles = walkFiles(BUILD_RP, (n) => n.endsWith(".json"));

if (bpJsonFiles.length === 0) fail("No JSON files found under build/BP");
if (rpJsonFiles.length === 0) fail("No JSON files found under build/RP");

for (const file of [...bpJsonFiles, ...rpJsonFiles]) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    jsonCache.set(file, parsed);
    pass();
  } catch (err) {
    fail(`JSON parse error in ${rel(file)}: ${err.message}`);
  }
}

// ==================================================
// 3. BP / RP manifest.json 検証 (v4.0.0)
// ==================================================
const bpManifestPath = path.join(BUILD_BP, "manifest.json");
const rpManifestPath = path.join(BUILD_RP, "manifest.json");
const bpManifest = jsonCache.get(bpManifestPath);
const rpManifest = jsonCache.get(rpManifestPath);

if (!bpManifest) {
  fail("Missing or invalid build/BP/manifest.json");
}
if (!rpManifest) {
  fail("Missing or invalid build/RP/manifest.json");
}

if (bpManifest && rpManifest) {
  const EXPECTED_VERSION = [4, 0, 0];
  if (!isExactTuple(bpManifest.header?.version, EXPECTED_VERSION)) {
    fail(`BP manifest header.version must be [4,0,0], got ${JSON.stringify(bpManifest.header?.version)}`);
  } else {
    pass();
  }
  if (!isExactTuple(rpManifest.header?.version, EXPECTED_VERSION)) {
    fail(`RP manifest header.version must be [4,0,0], got ${JSON.stringify(rpManifest.header?.version)}`);
  } else {
    pass();
  }

  const minEngine = bpManifest.header?.min_engine_version;
  if (compareSemverTuple(minEngine, [1, 21, 90]) < 0) {
    fail(`BP manifest min_engine_version must be >= [1,21,90], got ${JSON.stringify(minEngine)}`);
  } else {
    pass();
  }

  const rpMinEngine = rpManifest.header?.min_engine_version;
  if (compareSemverTuple(rpMinEngine, [1, 21, 90]) < 0) {
    fail(`RP manifest min_engine_version must be >= [1,21,90], got ${JSON.stringify(rpMinEngine)}`);
  } else {
    pass();
  }

  const deps = Array.isArray(bpManifest.dependencies) ? bpManifest.dependencies : [];
  const rawDepStr = JSON.stringify(deps);
  if (rawDepStr.includes("-beta")) {
    fail("BP manifest dependencies must NOT use '-beta' versions");
  } else {
    pass();
  }

  const serverDep = deps.find((d) => d.module_name === "@minecraft/server");
  if (!serverDep || serverDep.version !== "2.0.0") {
    fail(`BP manifest must depend on @minecraft/server@2.0.0 (got ${JSON.stringify(serverDep)})`);
  } else {
    pass();
  }

  const uiDep = deps.find((d) => d.module_name === "@minecraft/server-ui");
  if (!uiDep || uiDep.version !== "2.0.0") {
    fail(`BP manifest must depend on @minecraft/server-ui@2.0.0 (got ${JSON.stringify(uiDep)})`);
  } else {
    pass();
  }

  const rpUuid = rpManifest.header?.uuid;
  const rpVer = rpManifest.header?.version;
  const rpDep = deps.find((d) => d.uuid === rpUuid);
  if (!rpUuid || !rpDep) {
    fail(`BP manifest dependencies missing RP UUID (${rpUuid})`);
  } else if (JSON.stringify(rpDep.version) !== JSON.stringify(rpVer)) {
    fail(`BP manifest RP dependency version ${JSON.stringify(rpDep.version)} != RP version ${JSON.stringify(rpVer)}`);
  } else {
    pass();
  }

  const modules = Array.isArray(bpManifest.modules) ? bpManifest.modules : [];
  const scriptMod = modules.find((m) => m.type === "script");
  if (!scriptMod || scriptMod.entry !== "scripts/main.js") {
    fail(`BP manifest script module must have entry 'scripts/main.js' (got ${JSON.stringify(scriptMod)})`);
  } else {
    const entryFile = path.join(BUILD_BP, scriptMod.entry);
    if (!fs.existsSync(entryFile) || fs.statSync(entryFile).size === 0) {
      fail(`BP script entry file missing or empty: ${rel(entryFile)}`);
    } else {
      pass();
    }
  }
}

// ==================================================
// 4. Custom Components V2 チェック
// ==================================================
const bpItemFiles = walkFiles(path.join(BUILD_BP, "items"), (n) => n.endsWith(".json"));
const bpBlockFiles = walkFiles(path.join(BUILD_BP, "blocks"), (n) => n.endsWith(".json"));
const bpEntityFiles = walkFiles(path.join(BUILD_BP, "entities"), (n) => n.endsWith(".json"));

for (const file of [...bpItemFiles, ...bpBlockFiles]) {
  const data = jsonCache.get(file);
  if (data && hasKeyRecursive(data, "minecraft:custom_components")) {
    fail(`Legacy 'minecraft:custom_components' found in ${rel(file)}; must use Custom Components V2`);
  } else if (data) {
    pass();
  }
}

// ==================================================
// 5. RP アセットインデックス構築 (textures, models, animations, controllers)
// ==================================================
const itemTexturePath = path.join(BUILD_RP, "textures", "item_texture.json");
const terrainTexturePath = path.join(BUILD_RP, "textures", "terrain_texture.json");
const itemTextureData = jsonCache.get(itemTexturePath)?.texture_data ?? null;
const terrainTextureData = jsonCache.get(terrainTexturePath)?.texture_data ?? null;

if (!itemTextureData) fail("Missing or invalid build/RP/textures/item_texture.json");
if (!terrainTextureData) fail("Missing or invalid build/RP/textures/terrain_texture.json");

const allGeoIds = new Set();
const blockGeoIds = new Set();
for (const geoFile of walkFiles(path.join(BUILD_RP, "models"), (n) => n.endsWith(".geo.json"))) {
  const data = jsonCache.get(geoFile);
  if (!data) continue;
  const isBlockGeo = geoFile.startsWith(path.join(BUILD_RP, "models", "blocks") + path.sep);

  if (Array.isArray(data["minecraft:geometry"])) {
    for (const g of data["minecraft:geometry"]) {
      const id = g?.description?.identifier;
      if (typeof id === "string") {
        allGeoIds.add(id);
        if (isBlockGeo) blockGeoIds.add(id);
      }
    }
  } else {
    for (const k of Object.keys(data)) {
      if (k.startsWith("geometry.")) {
        allGeoIds.add(k);
        if (isBlockGeo) blockGeoIds.add(k);
      }
    }
  }
}

const animIds = new Set();
for (const animFile of walkFiles(path.join(BUILD_RP, "animations"), (n) => n.endsWith(".json"))) {
  const data = jsonCache.get(animFile);
  if (data?.animations && typeof data.animations === "object") {
    for (const k of Object.keys(data.animations)) animIds.add(k);
  }
}

const animCtrlIds = new Set();
for (const ctrlFile of walkFiles(path.join(BUILD_RP, "animation_controllers"), (n) => n.endsWith(".json"))) {
  const data = jsonCache.get(ctrlFile);
  if (data?.animation_controllers && typeof data.animation_controllers === "object") {
    for (const k of Object.keys(data.animation_controllers)) animCtrlIds.add(k);
  }
}

const renderCtrlIds = new Set();
for (const rcFile of walkFiles(path.join(BUILD_RP, "render_controllers"), (n) => n.endsWith(".json"))) {
  const data = jsonCache.get(rcFile);
  if (data?.render_controllers && typeof data.render_controllers === "object") {
    for (const k of Object.keys(data.render_controllers)) renderCtrlIds.add(k);
  }
}

const VANILLA_TEXTURES = new Set(["textures/misc/enchanted_item_glint"]);
const VANILLA_GEOMETRIES = new Set([
  "geometry.humanoid.armor.helmet",
  "geometry.humanoid.armor.chestplate",
  "geometry.humanoid.armor.leggings",
  "geometry.humanoid.armor.boots",
]);
const VANILLA_RENDER_CONTROLLERS = new Set([
  "controller.render.item_default",
  "controller.render.armor",
]);

// ==================================================
// 6. 参照整合性チェック (BP Items / Blocks, RP Attachables / Entities)
// ==================================================
const bpItemIds = new Set();
const bpBlockIds = new Set();
const bpEntityIds = new Set();
const usedCustomComponents = new Set();

const VALID_ENCHANTABLE_SLOTS = new Set([
  "all",
  "armor_feet",
  "armor_head",
  "armor_legs",
  "armor_torso",
  "axe",
  "bow",
  "carrot_on_stick",
  "cosmetic_head",
  "crossbow",
  "elytra",
  "fishing_rod",
  "flintsteel",
  "hoe",
  "pickaxe",
  "shears",
  "shield",
  "shovel",
  "spear",
  "sword",
  "trident",
]);

const bpItemFilesMap = new Map();

for (const file of bpItemFiles) {
  const data = jsonCache.get(file);
  const item = data?.["minecraft:item"];
  if (!item) {
    fail(`Missing 'minecraft:item' root in ${rel(file)}`);
    continue;
  }
  const id = item.description?.identifier;
  if (!id) {
    fail(`Missing description.identifier in ${rel(file)}`);
  } else {
    bpItemIds.add(id);
    bpItemFilesMap.set(id, { file, item });
  }

  const comps = item.components ?? {};
  for (const key of Object.keys(comps)) {
    if (key.startsWith("elden:")) usedCustomComponents.add(key);
  }

  const enchantable = comps["minecraft:enchantable"];
  if (enchantable !== undefined) {
    const slot = enchantable?.slot;
    if (slot === "armor_chest") {
      fail(`Invalid minecraft:enchantable.slot 'armor_chest' in ${rel(file)}; must use 'armor_torso'`);
    } else if (typeof slot !== "string" || !VALID_ENCHANTABLE_SLOTS.has(slot)) {
      fail(`Invalid minecraft:enchantable.slot '${slot}' in ${rel(file)}`);
    } else {
      pass();
    }
  }

  const iconComp = comps["minecraft:icon"];
  const iconKey =
    typeof iconComp === "string"
      ? iconComp
      : typeof iconComp?.texture === "string"
        ? iconComp.texture
        : typeof iconComp?.textures?.default === "string"
          ? iconComp.textures.default
          : null;

  if (!iconKey) {
    fail(`Missing minecraft:icon in ${rel(file)}`);
  } else if (itemTextureData) {
    const texEntry = itemTextureData[iconKey];
    if (!texEntry) {
      fail(`Item icon '${iconKey}' (${rel(file)}) not defined in RP/textures/item_texture.json`);
    } else {
      const paths = extractTexturePaths(texEntry);
      if (paths.length === 0) {
        fail(`Item icon '${iconKey}' in item_texture.json has no texture paths`);
      }
      for (const tp of paths) {
        if (!resolveRpTextureFile(tp)) {
          fail(`Item icon texture file missing for '${iconKey}': RP/${tp}.png`);
        } else {
          pass();
        }
      }
    }
  }
}

for (const file of bpBlockFiles) {
  const data = jsonCache.get(file);
  const block = data?.["minecraft:block"];
  if (!block) {
    fail(`Missing 'minecraft:block' root in ${rel(file)}`);
    continue;
  }
  const id = block.description?.identifier;
  if (!id) {
    fail(`Missing description.identifier in ${rel(file)}`);
  } else {
    bpBlockIds.add(id);
  }

  const comps = block.components ?? {};
  for (const key of Object.keys(comps)) {
    if (key.startsWith("elden:")) usedCustomComponents.add(key);
  }

  const geoComp = comps["minecraft:geometry"];
  const geoId = typeof geoComp === "string" ? geoComp : geoComp?.identifier;
  if (!geoId) {
    fail(`Missing minecraft:geometry in ${rel(file)}`);
  } else if (!blockGeoIds.has(geoId)) {
    fail(`Block geometry '${geoId}' (${rel(file)}) not found in RP/models/blocks/*.geo.json`);
  } else {
    pass();
  }

  const matInst = comps["minecraft:material_instances"];
  if (!matInst || typeof matInst !== "object") {
    fail(`Missing minecraft:material_instances in ${rel(file)}`);
  } else if (terrainTextureData) {
    for (const [slot, inst] of Object.entries(matInst)) {
      const texName = inst?.texture;
      if (!texName) {
        fail(`Block material_instances.${slot}.texture missing in ${rel(file)}`);
        continue;
      }
      const texEntry = terrainTextureData[texName];
      if (!texEntry) {
        fail(`Block texture '${texName}' (${rel(file)}) not defined in RP/textures/terrain_texture.json`);
        continue;
      }
      const paths = extractTexturePaths(texEntry);
      if (paths.length === 0) {
        fail(`Block texture '${texName}' in terrain_texture.json has no texture paths`);
      }
      for (const tp of paths) {
        if (!resolveRpTextureFile(tp)) {
          fail(`Block texture file missing for '${texName}': RP/${tp}.png`);
        } else {
          pass();
        }
      }
    }
  }
}

for (const file of bpEntityFiles) {
  const data = jsonCache.get(file);
  const id = data?.["minecraft:entity"]?.description?.identifier;
  if (!id) {
    fail(`Missing minecraft:entity.description.identifier in ${rel(file)}`);
  } else {
    bpEntityIds.add(id);
    pass();
  }
}

// RP Attachables
const rpAttachableIds = new Set();
const attachableFiles = walkFiles(path.join(BUILD_RP, "attachables"), (n) => n.endsWith(".json"));
for (const file of attachableFiles) {
  const data = jsonCache.get(file);
  const desc = data?.["minecraft:attachable"]?.description;
  if (!desc) {
    fail(`Missing minecraft:attachable.description in ${rel(file)}`);
    continue;
  }
  if (desc.identifier) {
    rpAttachableIds.add(desc.identifier);
  }

  for (const [k, geoId] of Object.entries(desc.geometry ?? {})) {
    if (!allGeoIds.has(geoId) && !VANILLA_GEOMETRIES.has(geoId)) {
      fail(`Attachable ${rel(file)} geometry.${k}='${geoId}' not found in RP/models`);
    } else {
      pass();
    }
  }

  for (const [k, texPath] of Object.entries(desc.textures ?? {})) {
    if (VANILLA_TEXTURES.has(texPath)) {
      pass();
      continue;
    }
    if (!resolveRpTextureFile(texPath)) {
      fail(`Attachable ${rel(file)} textures.${k}='${texPath}' file not found in RP`);
    } else {
      pass();
    }
  }

  const animMap = desc.animations ?? {};
  for (const [k, animId] of Object.entries(animMap)) {
    if (!animIds.has(animId) && !animCtrlIds.has(animId)) {
      fail(`Attachable ${rel(file)} animations.${k}='${animId}' not found in RP/animations or RP/animation_controllers`);
    } else {
      pass();
    }
  }

  for (const animRef of extractAnimateNames(desc.scripts?.animate)) {
    if (!(animRef in animMap)) {
      fail(`Attachable ${rel(file)} scripts.animate references undefined key '${animRef}'`);
    } else {
      pass();
    }
  }

  for (const rcEntry of desc.render_controllers ?? []) {
    const rcId = extractRenderControllerName(rcEntry);
    if (!rcId) {
      fail(`Attachable ${rel(file)} has invalid render_controller entry`);
    } else if (!renderCtrlIds.has(rcId) && !VANILLA_RENDER_CONTROLLERS.has(rcId)) {
      fail(`Attachable ${rel(file)} render_controller '${rcId}' not found in RP/render_controllers`);
    } else {
      pass();
    }
  }
}

// RP Entities
const rpEntityIds = new Set();
const rpEntityFiles = walkFiles(path.join(BUILD_RP, "entity"), (n) => n.endsWith(".entity.json"));
for (const file of rpEntityFiles) {
  const data = jsonCache.get(file);
  const desc = data?.["minecraft:client_entity"]?.description;
  if (!desc) {
    fail(`Missing minecraft:client_entity.description in ${rel(file)}`);
    continue;
  }
  if (desc.identifier) {
    rpEntityIds.add(desc.identifier);
  }

  for (const [k, geoId] of Object.entries(desc.geometry ?? {})) {
    if (!allGeoIds.has(geoId)) {
      fail(`Entity ${rel(file)} geometry.${k}='${geoId}' not found in RP/models`);
    } else {
      pass();
    }
  }

  for (const [k, texPath] of Object.entries(desc.textures ?? {})) {
    if (VANILLA_TEXTURES.has(texPath)) {
      pass();
      continue;
    }
    if (!resolveRpTextureFile(texPath)) {
      fail(`Entity ${rel(file)} textures.${k}='${texPath}' file not found in RP`);
    } else {
      pass();
    }
  }

  const animMap = desc.animations ?? {};
  for (const [k, animId] of Object.entries(animMap)) {
    if (!animIds.has(animId) && !animCtrlIds.has(animId)) {
      fail(`Entity ${rel(file)} animations.${k}='${animId}' not found in RP/animations or RP/animation_controllers`);
    } else {
      pass();
    }
  }

  for (const animRef of extractAnimateNames(desc.scripts?.animate)) {
    if (!(animRef in animMap)) {
      fail(`Entity ${rel(file)} scripts.animate references undefined key '${animRef}'`);
    } else {
      pass();
    }
  }

  for (const rcEntry of desc.render_controllers ?? []) {
    const rcId = extractRenderControllerName(rcEntry);
    if (!rcId) {
      fail(`Entity ${rel(file)} has invalid render_controller entry`);
    } else if (!renderCtrlIds.has(rcId)) {
      fail(`Entity ${rel(file)} render_controller '${rcId}' not found in RP/render_controllers`);
    } else {
      pass();
    }
  }
}

// ==================================================
// 6.5 v4.0 コンテンツ網羅チェック (33武器 / 44防具 / 15雑魚 / 9ボス / 8 NPC / 3霊体 / トレント / 祈祷・タリスマン・遺灰・消費ルーン / 64x64アイコン)
// ==================================================
if (WEAPON_LIST.length !== 33) fail(`Expected 33 weapons in WEAPON_LIST, got ${WEAPON_LIST.length}`);
else pass();
if (ARMOR_SET_LIST.length !== 11) fail(`Expected 11 armor sets in ARMOR_SET_LIST, got ${ARMOR_SET_LIST.length}`);
else pass();
if (ARMOR_ITEM_LIST.length !== 44) fail(`Expected 44 armor pieces in ARMOR_ITEM_LIST, got ${ARMOR_ITEM_LIST.length}`);
else pass();
if (MINION_LIST.length !== 15) fail(`Expected 15 minions in MINION_LIST, got ${MINION_LIST.length}`);
else pass();
if (BOSS_LIST.length !== 9) fail(`Expected 9 bosses in BOSS_LIST, got ${BOSS_LIST.length}`);
else pass();
if (ELDEN_NPCS.length !== 8) fail(`Expected 8 NPCs in ELDEN_NPCS, got ${ELDEN_NPCS.length}`);
else pass();
if (INCANTATION_LIST.length !== 8) fail(`Expected 8 incantations in INCANTATION_LIST, got ${INCANTATION_LIST.length}`);
else pass();
if (INCANTATION_SCROLLS.length !== 6) fail(`Expected 6 incantation scrolls in INCANTATION_SCROLLS, got ${INCANTATION_SCROLLS.length}`);
else pass();
if (TALISMAN_LIST.length !== 10) fail(`Expected 10 talismans in TALISMAN_LIST, got ${TALISMAN_LIST.length}`);
else pass();
if (CONSUMABLE_RUNES.length !== 4) fail(`Expected 4 consumable runes in CONSUMABLE_RUNES, got ${CONSUMABLE_RUNES.length}`);
else pass();
if (SPIRIT_ASH_LIST.length !== 3) fail(`Expected 3 spirit ashes in SPIRIT_ASH_LIST, got ${SPIRIT_ASH_LIST.length}`);
else pass();

function validateIcon64(iconPngPath, label) {
  const info = validatePngFile(iconPngPath);
  if (info && (info.width !== 64 || info.height !== 64)) {
    fail(`Icon PNG for ${label} must be 64x64, got ${info.width}x${info.height}: ${rel(iconPngPath)}`);
  } else if (info) {
    pass();
  }
}

for (const w of WEAPON_LIST) {
  if (!bpItemIds.has(w.id)) fail(`Missing BP item definition for weapon '${w.id}'`);
  else pass();

  if (!rpAttachableIds.has(w.id)) fail(`Missing RP attachable for weapon '${w.id}'`);
  else pass();

  const entry = bpItemFilesMap.get(w.id);
  if (entry) {
    const comps = entry.item?.components ?? {};
    const expectedComp = w.id === "elden:golden_order_seal" ? "elden:incantation_seal" : "elden:weapon_skill";
    if (!(expectedComp in comps)) {
      fail(`Weapon '${w.id}' (${rel(entry.file)}) missing component '${expectedComp}'`);
    } else {
      pass();
    }
  }

  const iconPng = path.join(BUILD_RP, "textures", "items", `${w.shortId}.png`);
  const tex3dPng = path.join(BUILD_RP, "textures", "models", "weapons", `${w.shortId}_3d.png`);
  const geoFile = path.join(BUILD_RP, "models", "entity", "weapons", `${w.shortId}.geo.json`);

  for (const requiredFile of [iconPng, tex3dPng, geoFile]) {
    if (!fs.existsSync(requiredFile)) {
      fail(`Missing weapon asset for '${w.id}': ${rel(requiredFile)}`);
    } else {
      pass();
    }
  }
  validateIcon64(iconPng, `weapon '${w.id}'`);
}

for (const set of ARMOR_SET_LIST) {
  const layer1 = path.join(BUILD_RP, "textures", "models", "armor", `${set.setId}_layer_1.png`);
  const layer2 = path.join(BUILD_RP, "textures", "models", "armor", `${set.setId}_layer_2.png`);
  const helm3d = path.join(BUILD_RP, "textures", "models", "armor", `${set.setId}_helmet_3d.png`);
  const helmGeo = path.join(BUILD_RP, "models", "entity", "armor", `${set.setId}_helmet.geo.json`);
  for (const requiredFile of [layer1, layer2, helm3d, helmGeo]) {
    if (!fs.existsSync(requiredFile)) {
      fail(`Missing armor set asset for '${set.setId}': ${rel(requiredFile)}`);
    } else {
      pass();
    }
  }
}

const EXPECTED_ARMOR_ENCHANT_SLOT = {
  helmet: "armor_head",
  chestplate: "armor_torso",
  leggings: "armor_legs",
  boots: "armor_feet",
};

for (const armor of ARMOR_ITEM_LIST) {
  if (!bpItemIds.has(armor.id)) fail(`Missing BP item definition for armor '${armor.id}'`);
  else pass();

  const entry = bpItemFilesMap.get(armor.id);
  if (entry) {
    const actualSlot = entry.item?.components?.["minecraft:enchantable"]?.slot;
    const expectedSlot = EXPECTED_ARMOR_ENCHANT_SLOT[armor.slotKind];
    if (actualSlot !== expectedSlot) {
      fail(
        `Armor '${armor.id}' (${rel(entry.file)}) enchantable.slot must be '${expectedSlot}', got '${actualSlot}'`
      );
    } else {
      pass();
    }
  }

  if (!rpAttachableIds.has(armor.id)) fail(`Missing RP attachable for armor '${armor.id}'`);
  else pass();

  const iconPng = path.join(BUILD_RP, "textures", "items", `${armor.shortId}.png`);
  if (!fs.existsSync(iconPng)) {
    fail(`Missing armor icon texture: ${rel(iconPng)}`);
  } else {
    pass();
    validateIcon64(iconPng, `armor '${armor.id}'`);
  }
}

for (const coreShortId of [
  "flask_crimson",
  "grace_guidance",
  "golden_seed",
  "site_of_grace_item",
  "elden_remembrance",
  "smithing_stone",
  "torrent_whistle",
  "spirit_bell",
  "talisman_pouch",
]) {
  const coreId = `elden:${coreShortId}`;
  if (!bpItemIds.has(coreId)) fail(`Missing BP item definition for core/v4 item '${coreId}'`);
  else pass();
  const iconPng = path.join(BUILD_RP, "textures", "items", `${coreShortId}.png`);
  validateIcon64(iconPng, `core/v4 item '${coreId}'`);
}

for (const r of CONSUMABLE_RUNES) {
  if (!bpItemIds.has(r.itemId)) fail(`Missing BP item definition for consumable rune '${r.itemId}'`);
  else pass();
  validateIcon64(path.join(BUILD_RP, "textures", "items", `${r.shortId}.png`), `consumable rune '${r.itemId}'`);
}

for (const t of TALISMAN_LIST) {
  if (!bpItemIds.has(t.itemId)) fail(`Missing BP item definition for talisman '${t.itemId}'`);
  else pass();
  validateIcon64(path.join(BUILD_RP, "textures", "items", `${t.shortId}.png`), `talisman '${t.itemId}'`);
}

for (const s of INCANTATION_SCROLLS) {
  if (!bpItemIds.has(s.itemId)) fail(`Missing BP item definition for scroll '${s.itemId}'`);
  else pass();
  validateIcon64(path.join(BUILD_RP, "textures", "items", `${s.shortId}.png`), `scroll '${s.itemId}'`);
}

for (const a of SPIRIT_ASH_LIST) {
  if (!bpItemIds.has(a.itemId)) fail(`Missing BP item definition for spirit ash '${a.itemId}'`);
  else pass();
  validateIcon64(path.join(BUILD_RP, "textures", "items", `${a.shortId}.png`), `spirit ash '${a.itemId}'`);
}

if (!bpBlockIds.has("elden:site_of_grace")) {
  fail("Missing BP block definition for 'elden:site_of_grace'");
} else {
  pass();
}

for (const boss of BOSS_LIST) {
  if (!boss.altarBlockId) {
    fail(`Boss '${boss.id}' missing altarBlockId`);
  } else if (!bpBlockIds.has(boss.altarBlockId)) {
    fail(`Missing BP altar block '${boss.altarBlockId}' for boss '${boss.id}'`);
  } else {
    pass();
  }
}

for (const mob of [...MINION_LIST, ...BOSS_LIST]) {
  if (!bpEntityIds.has(mob.id)) fail(`Missing BP entity definition for '${mob.id}'`);
  else pass();

  if (!rpEntityIds.has(mob.id)) fail(`Missing RP client_entity definition for '${mob.id}'`);
  else pass();

  const geoFile = path.join(BUILD_RP, "models", "entity", `${mob.shortId}.geo.json`);
  const texPng = path.join(BUILD_RP, "textures", "entity", `${mob.shortId}.png`);
  for (const requiredFile of [geoFile, texPng]) {
    if (!fs.existsSync(requiredFile)) {
      fail(`Missing mob asset for '${mob.id}': ${rel(requiredFile)}`);
    } else {
      pass();
    }
  }
}

for (const minion of MINION_LIST) {
  const spawnRuleFile = path.join(BUILD_BP, "spawn_rules", `${minion.shortId}.json`);
  if (!fs.existsSync(spawnRuleFile)) {
    fail(`Missing BP spawn_rules for minion '${minion.id}': ${rel(spawnRuleFile)}`);
  } else {
    pass();
  }
}

for (const npc of ELDEN_NPCS) {
  if (!bpEntityIds.has(npc.id)) fail(`Missing BP entity definition for NPC '${npc.id}'`);
  else pass();

  if (!rpEntityIds.has(npc.id)) fail(`Missing RP client_entity definition for NPC '${npc.id}'`);
  else pass();

  const geoFile = path.join(BUILD_RP, "models", "entity", `${npc.shortId}.geo.json`);
  const texPng = path.join(BUILD_RP, "textures", "entity", `${npc.shortId}.png`);
  for (const requiredFile of [geoFile, texPng]) {
    if (!fs.existsSync(requiredFile)) {
      fail(`Missing NPC asset for '${npc.id}': ${rel(requiredFile)}`);
    } else {
      pass();
    }
  }
}

for (const spirit of SPIRIT_ASH_LIST) {
  if (!bpEntityIds.has(spirit.entityId)) fail(`Missing BP entity definition for spirit '${spirit.entityId}'`);
  else pass();

  if (!rpEntityIds.has(spirit.entityId)) fail(`Missing RP client_entity definition for spirit '${spirit.entityId}'`);
  else pass();

  const geoFile = path.join(BUILD_RP, "models", "entity", `${spirit.entityShortId}.geo.json`);
  const texPng = path.join(BUILD_RP, "textures", "entity", `${spirit.entityShortId}.png`);
  for (const requiredFile of [geoFile, texPng]) {
    if (!fs.existsSync(requiredFile)) {
      fail(`Missing spirit asset for '${spirit.entityId}': ${rel(requiredFile)}`);
    } else {
      pass();
    }
  }
}

// 霊馬トレント (elden:torrent)
if (!bpEntityIds.has("elden:torrent")) fail("Missing BP entity definition for 'elden:torrent'");
else pass();
if (!rpEntityIds.has("elden:torrent")) fail("Missing RP client_entity definition for 'elden:torrent'");
else pass();
for (const requiredFile of [
  path.join(BUILD_RP, "models", "entity", "torrent.geo.json"),
  path.join(BUILD_RP, "textures", "entity", "torrent.png"),
]) {
  if (!fs.existsSync(requiredFile)) {
    fail(`Missing Torrent asset: ${rel(requiredFile)}`);
  } else {
    pass();
  }
}

// ==================================================
// 6.6 武器手持ちズレ修正の回帰防止チェック (正の +24 必須)
// ==================================================
const weaponAnimPath = path.join(BUILD_RP, "animations", "elden_weapons.animation.json");
const weaponAnimJson = jsonCache.get(weaponAnimPath);
if (!weaponAnimJson?.animations) {
  fail(`Missing or invalid ${rel(weaponAnimPath)}`);
} else {
  const animKeys = Object.keys(weaponAnimJson.animations);
  const requiredAnimKeys = [
    "animation.elden_weapon.hold_third_person",
    "animation.elden_weapon.hold_first_person",
    "animation.elden_weapon.swing_first_person",
  ];
  for (const animKey of requiredAnimKeys) {
    if (!weaponAnimJson.animations[animKey]) {
      fail(`Missing weapon animation '${animKey}' in ${rel(weaponAnimPath)}`);
    } else {
      pass();
    }
  }
  for (const animKey of animKeys) {
    const anim = weaponAnimJson.animations[animKey];
    const pos = anim?.bones?.rightItem?.position;
    if (
      !Array.isArray(pos) ||
      pos.length !== 3 ||
      Number(pos[0]) !== 0 ||
      Number(pos[1]) !== 24 ||
      Number(pos[2]) !== 0
    ) {
      fail(
        `Weapon animation '${animKey}' bones.rightItem.position must be [0, 24, 0] (positive +24), got ${JSON.stringify(pos)}`
      );
    } else {
      pass();
    }
  }
}

for (const w of WEAPON_LIST) {
  const geoPath = path.join(BUILD_RP, "models", "entity", "weapons", `${w.shortId}.geo.json`);
  const geoData = jsonCache.get(geoPath);
  const geo = Array.isArray(geoData?.["minecraft:geometry"]) ? geoData["minecraft:geometry"][0] : null;
  const bones = Array.isArray(geo?.bones) ? geo.bones : [];
  const rightItemBone = bones.find((b) => b.name === "rightItem");
  const weaponBodyBone = bones.find((b) => b.name === "weapon_body");

  if (!rightItemBone) {
    fail(`Weapon geometry ${rel(geoPath)} missing bone 'rightItem'`);
  } else if (!weaponBodyBone || weaponBodyBone.parent !== "rightItem") {
    fail(
      `Weapon geometry ${rel(geoPath)} must have child bone 'weapon_body' with parent 'rightItem'`
    );
  } else {
    pass();
  }
}

// ==================================================
// 6.7 カスタムパーティクル検証 (37種以上・専用PNG実在確認)
// ==================================================
const particleFiles = walkFiles(path.join(BUILD_RP, "particles"), (n) => n.endsWith(".particle.json"));
if (particleFiles.length < 37) {
  fail(`Expected at least 37 particle definitions in build/RP/particles, found ${particleFiles.length}`);
} else {
  pass();
}

const particleIds = new Set();
const particleCustomTextures = new Map();
for (const pFile of particleFiles) {
  const data = jsonCache.get(pFile);
  const desc = data?.particle_effect?.description;
  const id = desc?.identifier;
  const tex = desc?.basic_render_parameters?.texture;
  if (!id || typeof id !== "string") {
    fail(`Particle missing identifier in ${rel(pFile)}`);
    continue;
  }
  particleIds.add(id);
  if (!tex || typeof tex !== "string") {
    fail(`Particle '${id}' (${rel(pFile)}) missing basic_render_parameters.texture`);
    continue;
  }
  if (tex === "textures/particle/particles") {
    pass();
    continue;
  }
  if (!tex.startsWith("textures/particle/")) {
    fail(`Custom particle '${id}' texture '${tex}' must reside under textures/particle/`);
    continue;
  }
  const resolved = resolveRpTextureFile(tex);
  if (!resolved || !resolved.endsWith(".png")) {
    fail(`Custom particle '${id}' texture missing PNG: RP/${tex}.png`);
  } else {
    particleCustomTextures.set(id, resolved);
    validatePngFile(resolved);
  }
}

const REQUIRED_V3_CUSTOM_PARTICLES = [
  "elden:stance_break_ring",
  "elden:critical_strike",
  "elden:ghostflame_wave",
  "elden:angel_wings_slash",
  "elden:thundercloud_dash",
  "elden:scarlet_aeonia",
  "elden:earthshaker_wave",
];
const REQUIRED_V4_CUSTOM_PARTICLES = [
  "elden:black_flame",
  "elden:frenzied_flame",
  "elden:golden_discus",
  "elden:lightning_spear",
  "elden:spirit_summon",
  "elden:rune_shatter",
];
for (const pId of [...REQUIRED_V3_CUSTOM_PARTICLES, ...REQUIRED_V4_CUSTOM_PARTICLES]) {
  if (!particleIds.has(pId)) {
    fail(`Missing required custom particle definition: ${pId}`);
  } else if (!particleCustomTextures.has(pId)) {
    fail(`Custom particle '${pId}' must use a dedicated custom PNG under textures/particle/`);
  } else {
    pass();
  }
}

// ==================================================
// 6.8 ロード画面 UI 検証
// ==================================================
const uiDefsPath = path.join(BUILD_RP, "ui", "_ui_defs.json");
const progressScreenPath = path.join(BUILD_RP, "ui", "progress_screen.json");
const uiTexturePath = path.join(BUILD_RP, "textures", "ui_texture.json");
const logoPngPath = path.join(BUILD_RP, "textures", "ui", "eldencraft_logo.png");
const loadingMessagesPath = path.join(BUILD_RP, "texts", "loading_messages.json");

const uiDefs = jsonCache.get(uiDefsPath);
if (!uiDefs || !Array.isArray(uiDefs.ui_defs) || !uiDefs.ui_defs.includes("ui/progress_screen.json")) {
  fail(`Missing or invalid ${rel(uiDefsPath)} (must include 'ui/progress_screen.json' in ui_defs)`);
} else {
  pass();
}

const progressScreen = jsonCache.get(progressScreenPath);
const progressKeys = progressScreen && typeof progressScreen === "object" ? Object.keys(progressScreen) : [];
const hasWorldLoadingScreen = progressKeys.some(
  (k) => k === "world_loading_progress_screen" || k.startsWith("world_loading_progress_screen@")
);
const hasModalProgressScreen = progressKeys.some(
  (k) => k === "modal_progress_screen" || k.startsWith("modal_progress_screen@")
);
if (
  !progressScreen ||
  progressScreen.namespace !== "progress" ||
  !hasWorldLoadingScreen ||
  !hasModalProgressScreen
) {
  fail(
    `Missing or invalid ${rel(progressScreenPath)} (must define namespace 'progress', world_loading_progress_screen, and modal_progress_screen)`
  );
} else {
  pass();
}

const uiTextureJson = jsonCache.get(uiTexturePath);
if (!uiTextureJson || typeof uiTextureJson !== "object") {
  fail(`Missing or invalid ${rel(uiTexturePath)}`);
} else {
  const uiTexEntries = uiTextureJson.texture_data ?? uiTextureJson;
  const foundLogoRef = JSON.stringify(uiTextureJson).includes("eldencraft_logo");
  if (!foundLogoRef) {
    fail(`${rel(uiTexturePath)} does not reference 'eldencraft_logo'`);
  } else {
    pass();
  }
  if (uiTexEntries && typeof uiTexEntries === "object") {
    for (const [k, entry] of Object.entries(uiTexEntries)) {
      for (const tp of extractTexturePaths(entry)) {
        if (!resolveRpTextureFile(tp)) {
          fail(`UI texture '${k}' in ${rel(uiTexturePath)} missing file: RP/${tp}.png`);
        } else {
          pass();
        }
      }
    }
  }
}

validatePngFile(logoPngPath);

const loadingMessages = jsonCache.get(loadingMessagesPath);
const loadingMsgList = Array.isArray(loadingMessages)
  ? loadingMessages
  : loadingMessages?.loading_messages;
if (
  !Array.isArray(loadingMsgList) ||
  loadingMsgList.length === 0 ||
  loadingMsgList.some((m) => typeof m !== "string" || m.trim().length === 0)
) {
  fail(`Missing or invalid ${rel(loadingMessagesPath)} (must contain non-empty loading_messages strings)`);
} else {
  pass();
}

// ==================================================
// 7. 全 PNG ファイルの厳格フォーマット検証
// ==================================================
const allPngFiles = [
  ...walkFiles(BUILD_BP, (n) => n.endsWith(".png")),
  ...walkFiles(BUILD_RP, (n) => n.endsWith(".png")),
];
if (allPngFiles.length === 0) {
  fail("No .png files found in build/BP or build/RP");
}
for (const pngFile of allPngFiles) {
  validatePngFile(pngFile);
}

// ==================================================
// 8. カスタムコンポーネント登録チェック (src/scripts/main.ts)
// ==================================================
const REQUIRED_COMPONENTS = [
  "elden:weapon_skill",
  "elden:flask_crimson",
  "elden:grace_guidance",
  "elden:site_of_grace",
  "elden:boss_altar",
  // v4.0 新規8種
  "elden:consumable_rune",
  "elden:talisman_item",
  "elden:talisman_pouch",
  "elden:incantation_scroll",
  "elden:incantation_seal",
  "elden:spirit_bell",
  "elden:spirit_ash_item",
  "elden:torrent_whistle",
];

if (!fs.existsSync(MAIN_TS)) {
  fail(`Missing source file: ${rel(MAIN_TS)}`);
} else {
  const mainTsSource = fs.readFileSync(MAIN_TS, "utf8");
  const allComponentsToCheck = new Set([...REQUIRED_COMPONENTS, ...usedCustomComponents]);
  for (const compName of allComponentsToCheck) {
    const escaped = compName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regRegex = new RegExp(`registerCustomComponent\\(\\s*["'\`]${escaped}["'\`]`);
    if (!regRegex.test(mainTsSource)) {
      fail(`Custom component '${compName}' is NOT registered via registerCustomComponent in ${rel(MAIN_TS)}`);
    } else {
      pass();
    }
  }
}

// ==================================================
// 9. 多言語 .lang キー網羅チェック (ja_JP.lang & en_US.lang)
// ==================================================
for (const langName of ["ja_JP.lang", "en_US.lang"]) {
  const langPath = path.join(BUILD_RP, "texts", langName);
  if (!fs.existsSync(langPath)) {
    fail(`Missing localization file: ${rel(langPath)}`);
    continue;
  }
  const map = parseLangFile(langPath);
  for (const sysKey of ["pack.name", "pack.description"]) {
    if (!map.has(sysKey) || !map.get(sysKey)) {
      fail(`Localization ${langName} missing '${sysKey}'`);
    } else {
      pass();
    }
  }
  for (const itemId of bpItemIds) {
    const k = `item.${itemId}.name`;
    if (!map.has(k) || !map.get(k)) {
      fail(`Localization ${langName} missing item key '${k}'`);
    } else {
      pass();
    }
  }
  for (const blockId of bpBlockIds) {
    const k = `tile.${blockId}.name`;
    if (!map.has(k) || !map.get(k)) {
      fail(`Localization ${langName} missing block key '${k}'`);
    } else {
      pass();
    }
  }
  for (const entityId of bpEntityIds) {
    const k = `entity.${entityId}.name`;
    if (!map.has(k) || !map.get(k)) {
      fail(`Localization ${langName} missing entity key '${k}'`);
    } else {
      pass();
    }
  }
}

// ==================================================
// 10. dist/EldenCraft.mcaddon アーカイブ内容検証
// ==================================================
if (fs.existsSync(DIST_MCADDON)) {
  const stat = fs.statSync(DIST_MCADDON);
  if (stat.size <= 0) {
    fail(`Archive ${rel(DIST_MCADDON)} is empty (0 bytes)`);
  } else {
    pass();
    try {
      const listOut = execFileSync("unzip", ["-Z1", DIST_MCADDON], { encoding: "utf8" });
      const entries = new Set(
        listOut
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      );
      for (const requiredEntry of [
        "BP/manifest.json",
        "RP/manifest.json",
        "BP/scripts/main.js",
        "RP/animations/elden_weapons.animation.json",
        "RP/ui/_ui_defs.json",
        "RP/ui/progress_screen.json",
        "RP/textures/ui/eldencraft_logo.png",
        "RP/texts/loading_messages.json",
      ]) {
        if (!entries.has(requiredEntry)) {
          fail(`${rel(DIST_MCADDON)} missing archive entry '${requiredEntry}'`);
        } else {
          pass();
        }
      }
      if (entries.size < 40) {
        warn(`${rel(DIST_MCADDON)} has unusually few entries (${entries.size})`);
      }
    } catch (err) {
      fail(`Failed to inspect ${rel(DIST_MCADDON)} with unzip -Z1: ${err.message}`);
    }
  }
}

// ==================================================
// サマリー出力
// ==================================================
if (warnings.length > 0) {
  for (const w of warnings) {
    console.warn(`[validate][WARN] ${w}`);
  }
}

if (errors.length > 0) {
  console.error(`\n[validate] FAILED with ${errors.length} error(s) (${checksPassed} check(s) passed):`);
  for (const e of errors) {
    console.error(`  - ${e}`);
  }
  process.exit(1);
}

console.log(`[validate] ALL PASSED (${checksPassed} checks passed, 0 errors).`);
