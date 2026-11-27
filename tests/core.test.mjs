import { describe, it } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { Canvas, hexToRgba, mixColor } from "../tools/lib/png.mjs";
import { WEAPONS, WEAPON_LIST } from "../src/definitions/weapons.ts";
import { ARMOR_SETS, ARMOR_ITEMS, ARMOR_SET_LIST, ARMOR_ITEM_LIST } from "../src/definitions/armors.ts";
import { ELDEN_MOBS, BOSS_LIST, MINION_LIST, VANILLA_RUNE_TABLE } from "../src/definitions/mobs.ts";
import {
  INCANTATIONS,
  INCANTATION_LIST,
  INCANTATION_SCROLLS,
} from "../src/definitions/incantations.ts";
import {
  TALISMANS,
  TALISMAN_LIST,
  MAX_TALISMAN_SLOTS,
} from "../src/definitions/talismans.ts";
import {
  CONSUMABLE_RUNES,
  SPIRIT_ASHES,
  SPIRIT_ASH_LIST,
  ELDEN_NPCS,
  MAX_WEAPON_UPGRADE,
  MAX_SPIRIT_UPGRADE,
  getUpgradeDamageMultiplier,
  getUpgradeCost,
} from "../src/definitions/items.ts";
import {
  GACHA_SINGLE_COST,
  GACHA_TEN_COST,
  GACHA_PITY_LIMIT,
  STAR5_POOL,
  STAR4_POOL,
  STAR3_POOL,
  rollGachaOnce,
  rollGachaTen,
} from "../src/definitions/gacha.ts";
import {
  RUIN_CONFIGS,
  SMALL_RUIN_GRID_SIZE,
  TREASURE_SHRINE_GRID_SIZE,
  RUIN_TRIGGER_DISTANCE,
  BOSS_PROGRESSION_ORDER,
  SMALL_RUIN_LOOT_POOL,
  CHURCH_TOWER_LOOT_POOL,
  HIGH_TIER_LOOT_POOL,
} from "../src/definitions/structures.ts";
import {
  getBossRuinLocations,
  getSmallRuinAtCell,
  getTreasureShrineAtCell,
  getNearbyRuins,
  findGuidanceTarget,
} from "../src/scripts/world/ruinGrid.ts";

function parsePngChunks(buf) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(buf.subarray(0, 8).equals(sig), "PNG signature mismatch");
  const chunks = [];
  let offset = 8;
  while (offset < buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buf.subarray(offset + 8, offset + 8 + length);
    chunks.push({ type, length, data });
    offset += 12 + length;
  }
  assert.equal(offset, buf.length, "Trailing bytes after PNG chunks");
  return chunks;
}

describe("tools/lib/png.mjs", () => {
  it("Canvas creates transparent buffer by default and handles alpha blending", () => {
    const c = new Canvas(8, 8);
    assert.deepEqual(c.getPixel(0, 0), [0, 0, 0, 0]);
    assert.deepEqual(c.getPixel(-1, 99), [0, 0, 0, 0]);

    c.fillRect(1, 1, 4, 4, [200, 100, 50, 255]);
    assert.deepEqual(c.getPixel(2, 2), [200, 100, 50, 255]);

    // 50% 半透明の赤を重ねる
    c.setPixel(2, 2, [0, 0, 255, 128]);
    const blended = c.getPixel(2, 2);
    assert.equal(blended[3], 255);
    assert.ok(blended[0] >= 95 && blended[0] <= 105);
    assert.ok(blended[2] >= 148 && blended[2] <= 158);

    // 透明ピクセル上に半透明を描画するとアルファが保持される
    c.setPixel(7, 7, [255, 220, 100, 128]);
    const semi = c.getPixel(7, 7);
    assert.equal(semi[0], 255);
    assert.equal(semi[3], 128);
  });

  it("Canvas helper primitives (hexToRgba, mixColor, drawLine, fillCircle, drawPattern) work", () => {
    assert.deepEqual(hexToRgba("#ff8040"), [255, 128, 64, 255]);
    assert.deepEqual(hexToRgba("#10203080"), [16, 32, 48, 128]);
    assert.deepEqual(mixColor([0, 0, 0, 0], [100, 200, 50, 255], 0.5), [50, 100, 25, 128]);

    const c = new Canvas(16, 16);
    c.fillCircle(8, 8, 3, [255, 255, 255, 255]);
    assert.deepEqual(c.getPixel(8, 8), [255, 255, 255, 255]);
    assert.deepEqual(c.getPixel(0, 0), [0, 0, 0, 0]);

    c.drawLine(0, 0, 15, 0, [255, 0, 0, 255]);
    assert.deepEqual(c.getPixel(10, 0), [255, 0, 0, 255]);

    c.drawPattern(1, 12, ["AB", ".A"], {
      A: [10, 20, 30, 255],
      B: [40, 50, 60, 255],
    });
    assert.deepEqual(c.getPixel(1, 12), [10, 20, 30, 255]);
    assert.deepEqual(c.getPixel(2, 12), [40, 50, 60, 255]);
    assert.deepEqual(c.getPixel(1, 13), [0, 0, 0, 0]);
    assert.deepEqual(c.getPixel(2, 13), [10, 20, 30, 255]);
  });

  it("toPngBuffer() emits valid PNG header, IHDR size, RGBA data, and IEND", () => {
    const width = 16;
    const height = 12;
    const c = new Canvas(width, height);
    c.fillRect(0, 0, 4, 4, [255, 0, 0, 255]);
    c.setPixel(10, 8, [0, 255, 128, 96]);

    const png = c.toPngBuffer();
    const chunks = parsePngChunks(png);

    assert.equal(chunks[0].type, "IHDR");
    assert.equal(chunks[0].length, 13);
    assert.equal(chunks[0].data.readUInt32BE(0), width);
    assert.equal(chunks[0].data.readUInt32BE(4), height);
    assert.equal(chunks[0].data[8], 8); // bit depth
    assert.equal(chunks[0].data[9], 6); // RGBA

    const idatChunks = chunks.filter((ch) => ch.type === "IDAT");
    assert.ok(idatChunks.length >= 1);
    const inflated = zlib.inflateSync(Buffer.concat(idatChunks.map((ch) => ch.data)));
    assert.equal(inflated.length, (width * 4 + 1) * height);

    // 画素(10, 8)のRGBA値と透明度を確認
    const rowOffset = 8 * (width * 4 + 1) + 1 + 10 * 4;
    assert.equal(inflated[rowOffset], 0);
    assert.equal(inflated[rowOffset + 1], 255);
    assert.equal(inflated[rowOffset + 2], 128);
    assert.equal(inflated[rowOffset + 3], 96);

    const last = chunks[chunks.length - 1];
    assert.equal(last.type, "IEND");
    assert.equal(last.length, 0);
  });
});

const ALL_KNOWN_ELDEN_ITEM_IDS = new Set([
  ...Object.keys(WEAPONS),
  ...Object.keys(ARMOR_ITEMS),
  ...TALISMAN_LIST.map((t) => t.itemId),
  ...INCANTATION_SCROLLS.map((s) => s.itemId),
  ...CONSUMABLE_RUNES.map((r) => r.itemId),
  ...SPIRIT_ASH_LIST.map((a) => a.itemId),
  "elden:golden_seed",
  "elden:site_of_grace_item",
  "elden:elden_remembrance",
  "elden:smithing_stone",
  "elden:torrent_whistle",
  "elden:spirit_bell",
  "elden:talisman_pouch",
]);

describe("src/definitions v4.0 consistency", () => {
  it("weapons.ts defines all 33 weapons with poiseDamage, critMultiplier, and skills", () => {
    assert.equal(WEAPON_LIST.length, 33);
    assert.equal(Object.keys(WEAPONS).length, 33);

    const expectedIds = [
      "elden:moonveil",
      "elden:rivers_of_blood",
      "elden:dark_moon_greatsword",
      "elden:starscourge_greatsword",
      "elden:hand_of_malenia",
      "elden:glintstone_staff",
      "elden:antspur_rapier",
      "elden:executioners_greataxe",
      "elden:blasphemous_blade",
      "elden:sacred_relic_sword",
      "elden:malikeths_black_blade",
      "elden:mohgwyns_sacred_spear",
      "elden:bolt_of_gransax",
      "elden:sword_of_night_and_flame",
      "elden:eleonoras_poleblade",
      "elden:bloodhounds_fang",
      "elden:golden_halberd",
      "elden:axe_of_godfrey",
      "elden:dragon_kings_cragblade",
      "elden:greatsword",
      "elden:misericorde",
      "elden:deaths_poker",
      "elden:winged_scythe",
      "elden:ruins_greatsword",
      "elden:golden_order_seal",
      "elden:giant_crusher",
      "elden:black_knife",
      "elden:marikas_hammer",
      "elden:royal_greatsword",
      "elden:nagakiba",
      "elden:vykes_war_spear",
      "elden:giants_red_braid",
      "elden:carian_regal_scepter",
    ];
    for (const id of expectedIds) {
      assert.ok(WEAPONS[id], `Missing weapon ${id}`);
    }

    const shortIds = new Set();
    for (const w of WEAPON_LIST) {
      assert.equal(w.id, `elden:${w.shortId}`);
      assert.ok(!shortIds.has(w.shortId), `Duplicate shortId ${w.shortId}`);
      shortIds.add(w.shortId);
      assert.ok(w.baseDamage > 0);
      assert.ok(w.poiseDamage > 0, `poiseDamage must be > 0 for ${w.id}`);
      assert.ok(w.skillCooldownSec > 0);
      assert.ok(w.skillDamageMultiplier > 0);
      assert.ok(w.nameJa.length > 0 && w.nameEn.length > 0);
      assert.ok(w.skillNameJa.length > 0);
      assert.ok([1, 2, 3].includes(w.rarityTier), `Invalid rarityTier for ${w.id}`);
      if (w.critMultiplier !== undefined) {
        assert.ok(w.critMultiplier >= 1.0, `Invalid critMultiplier for ${w.id}`);
      }
      if (w.hitStatus) {
        assert.ok(["bleed", "frostbite", "scarlet_rot"].includes(w.hitStatus.type));
        assert.ok(w.hitStatus.amount > 0);
      }
      if (w.skillStatus) {
        assert.ok(["bleed", "frostbite", "scarlet_rot"].includes(w.skillStatus.type));
        assert.ok(w.skillStatus.amount > 0);
      }
    }

    assert.equal(WEAPONS["elden:misericorde"].critMultiplier, 1.6);
    assert.equal(WEAPONS["elden:golden_order_seal"].category, "seal");

    for (const dualId of [
      "elden:glintstone_staff",
      "elden:sword_of_night_and_flame",
      "elden:golden_order_seal",
      "elden:carian_regal_scepter",
    ]) {
      const w = WEAPONS[dualId];
      assert.ok(w.altSkillNameJa, `Missing altSkillNameJa on ${dualId}`);
      assert.ok((w.altSkillCooldownSec ?? 0) > 0, `Invalid altSkillCooldownSec on ${dualId}`);
    }
  });

  it("armors.ts defines 11 armor sets and 44 armor pieces with valid stats and set bonuses", () => {
    assert.equal(ARMOR_SET_LIST.length, 11);
    assert.equal(Object.keys(ARMOR_SETS).length, 11);
    assert.equal(ARMOR_ITEM_LIST.length, 44);
    assert.equal(Object.keys(ARMOR_ITEMS).length, 44);

    const expectedSets = [
      "raging_wolf",
      "radahn",
      "malenia",
      "maliketh_armor",
      "snow_witch",
      "crucible",
      "blaidd",
      "tree_sentinel_armor",
      "white_mask",
      "black_knife_armor",
      "bull_goat",
    ];
    for (const setId of expectedSets) {
      const set = ARMOR_SETS[setId];
      assert.ok(set, `Missing armor set ${setId}`);
      assert.equal(set.setId, setId);
      assert.ok([4, 5].includes(set.rarity));
      assert.ok(set.nameJa.length > 0 && set.nameEn.length > 0);
      assert.ok(set.durabilityBase > 0);
      assert.ok(set.setBonus.summaryJa.length > 0);
      assert.ok(set.setBonus.skillDamageMult >= 1);
      if (set.setBonus.critMult !== undefined) {
        assert.ok(set.setBonus.critMult >= 1);
      }
      if (set.setBonus.incantationMult !== undefined) {
        assert.ok(set.setBonus.incantationMult >= 1);
      }

      for (const slot of ["helmet", "chestplate", "leggings", "boots"]) {
        assert.ok(set.protection[slot] > 0);
        const itemId = `elden:${setId}_${slot}`;
        const item = ARMOR_ITEMS[itemId];
        assert.ok(item, `Missing armor item ${itemId}`);
        assert.equal(item.setId, setId);
        assert.equal(item.slotKind, slot);
        assert.ok(item.protection > 0);
        assert.ok(item.durability > 0);
      }
    }

    const expectedSlots = new Set([
      "slot.armor.head",
      "slot.armor.chest",
      "slot.armor.legs",
      "slot.armor.feet",
    ]);
    const itemIds = new Set();
    for (const item of ARMOR_ITEM_LIST) {
      assert.equal(item.id, `elden:${item.shortId}`);
      assert.ok(!itemIds.has(item.id), `Duplicate armor id ${item.id}`);
      itemIds.add(item.id);
      assert.ok(expectedSlots.has(item.minecraftSlot), `Invalid slot ${item.minecraftSlot}`);
    }
  });

  it("mobs.ts defines 15 minions and 9 bosses with poiseMax and valid parameters", () => {
    assert.equal(MINION_LIST.length, 15);
    assert.equal(BOSS_LIST.length, 9);
    assert.equal(Object.keys(ELDEN_MOBS).length, 24);

    const expectedMinions = [
      "elden:banished_knight",
      "elden:omenkiller",
      "elden:cleanrot_knight",
      "elden:crucible_knight",
      "elden:albinauric",
      "elden:godrick_soldier",
      "elden:glintstone_sorcerer",
      "elden:black_knife_assassin",
      "elden:living_jar",
      "elden:godskin_apostle",
      "elden:nights_cavalry",
      "elden:troll",
      "elden:sanguine_noble",
      "elden:imp",
      "elden:kindred_of_rot",
    ];
    for (const id of expectedMinions) {
      assert.ok(ELDEN_MOBS[id] && !ELDEN_MOBS[id].isBoss, `Missing minion ${id}`);
    }

    const expectedBosses = [
      "elden:tree_sentinel",
      "elden:margit",
      "elden:radahn",
      "elden:mohg",
      "elden:godfrey",
      "elden:maliketh",
      "elden:placidusax",
      "elden:malenia",
      "elden:elden_beast",
    ];
    for (const id of expectedBosses) {
      assert.ok(ELDEN_MOBS[id] && ELDEN_MOBS[id].isBoss, `Missing boss ${id}`);
    }

    for (const m of Object.values(ELDEN_MOBS)) {
      assert.equal(m.id, `elden:${m.shortId}`);
      assert.ok(m.maxHealth > 0);
      assert.ok(m.poiseMax > 0, `poiseMax must be > 0 for ${m.id}`);
      assert.ok(m.attackDamage > 0);
      assert.ok(m.runeReward > 0);
      assert.ok(m.statusResistance.bleed > 0);
      assert.ok(m.statusResistance.frostbite > 0);
      assert.ok(m.statusResistance.scarlet_rot > 0);
      if (m.rareDrop) {
        assert.ok(m.rareDrop.chance > 0 && m.rareDrop.chance <= 1);
        assert.ok(
          ALL_KNOWN_ELDEN_ITEM_IDS.has(m.rareDrop.itemId),
          `Unexpected rareDrop item: ${m.rareDrop.itemId}`
        );
      }
    }

    for (const boss of BOSS_LIST) {
      assert.ok(boss.altarBlockId?.startsWith("elden:altar_"));
      assert.ok(boss.ruinId && boss.ruinId in RUIN_CONFIGS);
      assert.ok(Array.isArray(boss.guaranteedDrops) && boss.guaranteedDrops.length > 0);
      for (const dropId of boss.guaranteedDrops) {
        assert.ok(
          ALL_KNOWN_ELDEN_ITEM_IDS.has(dropId),
          `Unexpected boss guaranteed drop: ${dropId}`
        );
      }
    }

    assert.ok(Object.keys(VANILLA_RUNE_TABLE).length >= 10);
    for (const [id, runes] of Object.entries(VANILLA_RUNE_TABLE)) {
      assert.ok(id.startsWith("minecraft:"));
      assert.ok(runes > 0);
    }
  });

  it("incantations.ts defines 8 incantations (2 default) and 6 valid prayerbooks", () => {
    assert.equal(INCANTATION_LIST.length, 8);
    assert.equal(Object.keys(INCANTATIONS).length, 8);
    assert.equal(INCANTATION_SCROLLS.length, 6);

    const defaults = INCANTATION_LIST.filter((i) => i.unlockedByDefault);
    const unlockables = INCANTATION_LIST.filter((i) => !i.unlockedByDefault);
    assert.equal(defaults.length, 2);
    assert.equal(unlockables.length, 6);
    assert.deepEqual(
      defaults.map((i) => i.id).sort(),
      ["blessing_of_erdtree", "lightning_spear"]
    );

    for (const inc of INCANTATION_LIST) {
      assert.ok(inc.nameJa.length > 0 && inc.nameEn.length > 0);
      assert.ok(inc.cooldownSec > 0);
      assert.ok(inc.basePower > 0);
      assert.ok(inc.descriptionJa.length > 0);
    }

    const scrollItemIds = new Set();
    for (const scroll of INCANTATION_SCROLLS) {
      assert.ok(scroll.incantationId in INCANTATIONS);
      assert.equal(scroll.itemId, `elden:${scroll.shortId}`);
      assert.ok(!scrollItemIds.has(scroll.itemId), `Duplicate scroll ${scroll.itemId}`);
      scrollItemIds.add(scroll.itemId);
      assert.equal(INCANTATIONS[scroll.incantationId].unlockedByDefault, false);
      assert.equal(INCANTATIONS[scroll.incantationId].scrollItemId, scroll.itemId);
    }
  });

  it("talismans.ts defines 10 talismans and MAX_TALISMAN_SLOTS === 4", () => {
    assert.equal(MAX_TALISMAN_SLOTS, 4);
    assert.equal(TALISMAN_LIST.length, 10);
    assert.equal(Object.keys(TALISMANS).length, 10);

    const itemIds = new Set();
    for (const t of TALISMAN_LIST) {
      assert.equal(t.itemId, `elden:${t.shortId}`);
      assert.ok(!itemIds.has(t.itemId), `Duplicate talisman itemId ${t.itemId}`);
      itemIds.add(t.itemId);
      assert.ok([4, 5].includes(t.rarity));
      assert.ok(t.nameJa.length > 0 && t.nameEn.length > 0);
      assert.ok(t.descriptionJa.length > 0);
    }
  });

  it("items.ts defines 4 consumable runes, 3 spirit ashes, 8 NPCs, and upgrade curves", () => {
    assert.equal(CONSUMABLE_RUNES.length, 4);
    let prevAmount = 0;
    for (const r of CONSUMABLE_RUNES) {
      assert.equal(r.itemId, `elden:${r.shortId}`);
      assert.ok(r.amount > prevAmount, `Expected strictly increasing rune amount for ${r.itemId}`);
      prevAmount = r.amount;
      assert.ok(r.nameJa.length > 0 && r.nameEn.length > 0);
    }
    assert.deepEqual(
      CONSUMABLE_RUNES.map((r) => r.amount),
      [400, 1800, 5000, 12000]
    );

    assert.equal(SPIRIT_ASH_LIST.length, 3);
    assert.equal(Object.keys(SPIRIT_ASHES).length, 3);
    assert.equal(SPIRIT_ASHES.wolves.spawnCount, 3);
    assert.equal(SPIRIT_ASHES.mimic.spawnCount, 1);
    assert.equal(SPIRIT_ASHES.tiche.spawnCount, 1);
    for (const ash of SPIRIT_ASH_LIST) {
      assert.equal(ash.itemId, `elden:${ash.shortId}`);
      assert.equal(ash.entityId, `elden:${ash.entityShortId}`);
      assert.ok(ash.spawnCount >= 1);
      assert.ok(ash.baseHp > 0 && ash.baseDamage > 0);
      assert.ok(ash.nameJa.length > 0 && ash.nameEn.length > 0);
    }

    assert.equal(ELDEN_NPCS.length, 8);
    assert.equal(ELDEN_NPCS.filter((n) => n.location === "roundtable").length, 5);
    assert.equal(ELDEN_NPCS.filter((n) => n.location === "world").length, 3);
    const npcIds = new Set();
    for (const npc of ELDEN_NPCS) {
      assert.equal(npc.id, `elden:${npc.shortId}`);
      assert.ok(!npcIds.has(npc.id), `Duplicate NPC id ${npc.id}`);
      npcIds.add(npc.id);
      assert.ok(npc.nameJa.length > 0 && npc.nameEn.length > 0);
    }

    assert.equal(MAX_WEAPON_UPGRADE, 10);
    assert.equal(MAX_SPIRIT_UPGRADE, 5);
    assert.equal(getUpgradeDamageMultiplier(-3), 1.0);
    assert.equal(getUpgradeDamageMultiplier(0), 1.0);
    assert.ok(Math.abs(getUpgradeDamageMultiplier(5) - 1.4) < 1e-9);
    assert.ok(Math.abs(getUpgradeDamageMultiplier(10) - 1.8) < 1e-9);
    assert.ok(Math.abs(getUpgradeDamageMultiplier(99) - 1.8) < 1e-9);

    assert.deepEqual(getUpgradeCost(-1), { stones: 1, runes: 300 });
    assert.deepEqual(getUpgradeCost(0), { stones: 1, runes: 300 });
    assert.deepEqual(getUpgradeCost(1), { stones: 1, runes: 650 });
    assert.deepEqual(getUpgradeCost(2), { stones: 2, runes: 1000 });
    assert.deepEqual(getUpgradeCost(9), { stones: 5, runes: 3450 });
    assert.deepEqual(getUpgradeCost(15), { stones: 5, runes: 3450 });
  });

  it("structures.ts defines 14 structures, 9-boss progression, and 3 valid loot pools", () => {
    const kinds = Object.keys(RUIN_CONFIGS);
    assert.equal(kinds.length, 14);
    assert.deepEqual(
      kinds.sort(),
      [
        "dragon_storm",
        "erdtree_church",
        "erdtree_sanctuary",
        "evergaol",
        "farum_azula",
        "haligtree_roots",
        "leyndell_throne",
        "mohgwyn_palace",
        "radahn_dunes",
        "small_ruin",
        "sorcerer_tower",
        "stormveil_gate",
        "treasure_shrine",
        "tree_sentinel_road",
      ]
    );
    assert.equal(SMALL_RUIN_GRID_SIZE, 260);
    assert.equal(TREASURE_SHRINE_GRID_SIZE, 160);
    assert.equal(RUIN_TRIGGER_DISTANCE, 80);
    assert.equal(BOSS_PROGRESSION_ORDER.length, 9);

    for (const kind of BOSS_PROGRESSION_ORDER) {
      const cfg = RUIN_CONFIGS[kind];
      assert.ok(cfg, `Missing RUIN_CONFIGS entry for ${kind}`);
      assert.ok(cfg.bossId && cfg.bossId in ELDEN_MOBS);
      assert.equal(ELDEN_MOBS[cfg.bossId].ruinId, kind);
      assert.equal(cfg.altarBlockId, ELDEN_MOBS[cfg.bossId].altarBlockId);
      assert.ok(typeof cfg.minSpawnDistance === "number" && typeof cfg.maxSpawnDistance === "number");
      assert.ok(cfg.minSpawnDistance < cfg.maxSpawnDistance);
    }

    for (const boss of BOSS_LIST) {
      assert.ok(BOSS_PROGRESSION_ORDER.includes(boss.ruinId), `Boss ruin ${boss.ruinId} missing from BOSS_PROGRESSION_ORDER`);
    }

    for (const [poolName, pool] of [
      ["SMALL_RUIN_LOOT_POOL", SMALL_RUIN_LOOT_POOL],
      ["CHURCH_TOWER_LOOT_POOL", CHURCH_TOWER_LOOT_POOL],
      ["HIGH_TIER_LOOT_POOL", HIGH_TIER_LOOT_POOL],
    ]) {
      assert.ok(pool.length > 0, `${poolName} must not be empty`);
      for (const entry of pool) {
        assert.ok(entry.weight > 0, `${poolName} entry ${entry.itemId} weight must be > 0`);
        assert.ok(entry.minCount >= 1 && entry.minCount <= entry.maxCount);
        if (entry.itemId.startsWith("elden:")) {
          assert.ok(
            ALL_KNOWN_ELDEN_ITEM_IDS.has(entry.itemId),
            `Unknown elden loot item in ${poolName}: ${entry.itemId}`
          );
        }
      }
    }
  });
});

describe("src/definitions/gacha.ts", () => {
  it("exposes valid costs, pity limit, and non-empty rarity pools", () => {
    assert.equal(GACHA_SINGLE_COST, 1000);
    assert.equal(GACHA_TEN_COST, 9000);
    assert.equal(GACHA_PITY_LIMIT, 30);

    assert.ok(STAR5_POOL.length > 0);
    assert.ok(STAR4_POOL.length > 0);
    assert.ok(STAR3_POOL.length > 0);

    for (const entry of [...STAR5_POOL, ...STAR4_POOL, ...STAR3_POOL]) {
      assert.ok([3, 4, 5].includes(entry.rarity));
      assert.ok(entry.count >= 1);
      assert.ok(entry.labelJa.length > 0);
      if (entry.kind === "item") {
        assert.ok(entry.itemId);
        if (entry.itemId.startsWith("elden:")) {
          assert.ok(
            ALL_KNOWN_ELDEN_ITEM_IDS.has(entry.itemId),
            `Unknown elden gacha item: ${entry.itemId}`
          );
        }
      } else {
        assert.equal(entry.kind, "runes");
        assert.ok((entry.runesAmount ?? 0) > 0);
      }
    }
  });

  it("rollGachaOnce handles ★3/★4/★5 probabilities and pity progression", () => {
    const r5 = rollGachaOnce(5, () => 0.01);
    assert.equal(r5.reward.rarity, 5);
    assert.equal(r5.nextPity, 0);

    const r4 = rollGachaOnce(5, () => 0.15);
    assert.equal(r4.reward.rarity, 4);
    assert.equal(r4.nextPity, 6);

    const r3 = rollGachaOnce(5, () => 0.8);
    assert.equal(r3.reward.rarity, 3);
    assert.equal(r3.nextPity, 6);

    const forced4 = rollGachaOnce(5, () => 0.99, true);
    assert.ok(forced4.reward.rarity >= 4);
    assert.equal(forced4.nextPity, 6);
  });

  it("rollGachaTen guarantees at least one ★4+ slot even on worst-case RNG", () => {
    const res = rollGachaTen(0, () => 0.999);
    assert.equal(res.rewards.length, 10);
    assert.ok(
      res.rewards.some((r) => r.rarity >= 4),
      "10-pull must guarantee at least one ★4 or higher reward"
    );
    assert.equal(res.rewards.filter((r) => r.rarity >= 4).length, 1);
    assert.equal(res.rewards[9].rarity, 4);
    assert.equal(res.nextPity, 10);
  });

  it("30-pull pity (pityCount = 29) always drops ★5 and resets nextPity to 0", () => {
    for (const rngVal of [0.0, 0.5, 0.999]) {
      const res = rollGachaOnce(29, () => rngVal);
      assert.equal(res.reward.rarity, 5, `Expected ★5 at pityCount=29 with rng=${rngVal}`);
      assert.equal(res.nextPity, 0, "nextPity must reset to 0 on pity hit");
    }

    // 10連の途中で天井(29->30)に到達した場合も確実に★5が出て天井カウントがリセットされる
    const tenRes = rollGachaTen(25, () => 0.999);
    assert.equal(tenRes.rewards.length, 10);
    assert.equal(tenRes.rewards[4].rarity, 5);
    assert.equal(tenRes.nextPity, 5);
  });
});

describe("src/scripts/world/ruinGrid.ts", () => {
  const EXPLORE_KINDS = new Set([
    "small_ruin",
    "erdtree_church",
    "sorcerer_tower",
    "evergaol",
    "treasure_shrine",
  ]);

  it("is deterministic for identical seeds and varies for different seeds", () => {
    const bossesA1 = getBossRuinLocations(123456);
    const bossesA2 = getBossRuinLocations(123456);
    const bossesB = getBossRuinLocations(987654);

    assert.deepEqual(bossesA1, bossesA2);
    assert.notDeepEqual(
      bossesA1.map((r) => [r.x, r.z]),
      bossesB.map((r) => [r.x, r.z])
    );

    const smallA1 = getSmallRuinAtCell(123456, 2, -3);
    const smallA2 = getSmallRuinAtCell(123456, 2, -3);
    const smallB = getSmallRuinAtCell(987654, 2, -3);
    const smallOtherCell = getSmallRuinAtCell(123456, 3, -3);

    assert.deepEqual(smallA1, smallA2);
    assert.notEqual(smallA1.key, smallOtherCell.key);
    assert.ok(smallA1.x !== smallB.x || smallA1.z !== smallB.z);
    assert.ok(
      ["small_ruin", "erdtree_church", "sorcerer_tower", "evergaol"].includes(smallA1.kind),
      `Unexpected exploration ruin kind: ${smallA1.kind}`
    );

    const shrineA1 = getTreasureShrineAtCell(123456, -2, 4);
    const shrineA2 = getTreasureShrineAtCell(123456, -2, 4);
    const shrineB = getTreasureShrineAtCell(987654, -2, 4);
    assert.deepEqual(shrineA1, shrineA2);
    assert.equal(shrineA1.kind, "treasure_shrine");
    assert.ok(shrineA1.x >= -2 * TREASURE_SHRINE_GRID_SIZE && shrineA1.x < -1 * TREASURE_SHRINE_GRID_SIZE);
    assert.ok(shrineA1.z >= 4 * TREASURE_SHRINE_GRID_SIZE && shrineA1.z < 5 * TREASURE_SHRINE_GRID_SIZE);
    assert.ok(shrineA1.x !== shrineB.x || shrineA1.z !== shrineB.z);
  });

  it("places all 9 boss ruins within specified distance bands from origin", () => {
    for (const seed of [1001, 424242, 1999999999]) {
      const bosses = getBossRuinLocations(seed);
      assert.equal(bosses.length, 9);
      assert.deepEqual(
        bosses.map((b) => b.kind),
        BOSS_PROGRESSION_ORDER
      );
      for (const b of bosses) {
        const cfg = RUIN_CONFIGS[b.kind];
        const minD = cfg.minSpawnDistance;
        const maxD = cfg.maxSpawnDistance;
        assert.ok(typeof minD === "number" && typeof maxD === "number", `Missing distance band for ${b.kind}`);
        const dist = Math.hypot(b.x, b.z);
        assert.ok(
          dist >= minD && dist <= maxD,
          `Seed ${seed} ${b.kind} distance ${dist.toFixed(1)} out of [${minD}, ${maxD}]`
        );
      }
    }
  });

  it("getNearbyRuins finds boss ruins, exploration ruins, and 160m treasure shrines within radius", () => {
    const seed = 77777;
    const bosses = getBossRuinLocations(seed);
    const margit = bosses.find((b) => b.kind === "stormveil_gate");
    assert.ok(margit);

    const nearMargit = getNearbyRuins(seed, margit.x + 10, margit.z - 10, 80);
    assert.ok(nearMargit.some((r) => r.key === margit.key));

    const nearOrigin = getNearbyRuins(seed, 0, 0, 350);
    assert.ok(nearOrigin.some((r) => r.kind === "treasure_shrine"), "Expected 160m treasure_shrine near origin");
    assert.ok(
      nearOrigin.some((r) =>
        ["small_ruin", "erdtree_church", "sorcerer_tower", "evergaol"].includes(r.kind)
      ),
      "Expected 260m exploration ruin near origin"
    );
    for (const r of nearOrigin) {
      assert.ok(Math.hypot(r.x, r.z) <= 350 + 1e-6);
    }
  });

  it("findGuidanceTarget routes progression across all 9 bosses and exploration structures", () => {
    const seed = 555123;
    const bossIdsInOrder = BOSS_PROGRESSION_ORDER.map((kind) =>
      RUIN_CONFIGS[kind].bossId.replace(/^elden:/, "")
    );

    const defeated = [];
    for (let i = 0; i < BOSS_PROGRESSION_ORDER.length; i++) {
      const target = findGuidanceTarget(seed, 0, 0, defeated, [], "boss");
      assert.equal(target.kind, BOSS_PROGRESSION_ORDER[i]);
      defeated.push(bossIdsInOrder[i]);
    }

    // 全9ボス撃破後は最寄りの探索構造物または宝箱祭壇へ案内
    const tAllDefeated = findGuidanceTarget(seed, 0, 0, defeated, [], "boss");
    assert.ok(EXPLORE_KINDS.has(tAllDefeated.kind), `Unexpected fallback kind: ${tAllDefeated.kind}`);

    // small モードでは生成済み構造物をスキップして別の未生成探索構造物を選択
    const s1 = findGuidanceTarget(seed, 0, 0, [], [], "small");
    assert.ok(EXPLORE_KINDS.has(s1.kind));
    const s2 = findGuidanceTarget(seed, 0, 0, [], [s1.key], "small");
    assert.ok(EXPLORE_KINDS.has(s2.kind));
    assert.notEqual(s2.key, s1.key);
  });
});
