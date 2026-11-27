import { describe, it } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { Canvas, hexToRgba, mixColor } from "../tools/lib/png.mjs";
import { WEAPONS, WEAPON_LIST } from "../src/definitions/weapons.ts";
import { ELDEN_MOBS, BOSS_LIST, MINION_LIST, VANILLA_RUNE_TABLE } from "../src/definitions/mobs.ts";
import {
  RUIN_CONFIGS,
  SMALL_RUIN_GRID_SIZE,
  RUIN_TRIGGER_DISTANCE,
  SMALL_RUIN_LOOT_POOL,
} from "../src/definitions/structures.ts";
import {
  getBossRuinLocations,
  getSmallRuinAtCell,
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

describe("src/definitions consistency", () => {
  it("weapons.ts defines all 8 weapons with valid stats and skills", () => {
    assert.equal(WEAPON_LIST.length, 8);
    assert.equal(Object.keys(WEAPONS).length, 8);

    const expectedIds = [
      "elden:moonveil",
      "elden:rivers_of_blood",
      "elden:dark_moon_greatsword",
      "elden:starscourge_greatsword",
      "elden:hand_of_malenia",
      "elden:glintstone_staff",
      "elden:antspur_rapier",
      "elden:executioners_greataxe",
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
      assert.ok(w.skillCooldownSec > 0);
      assert.ok(w.skillDamageMultiplier > 0);
      assert.ok(w.nameJa.length > 0 && w.nameEn.length > 0);
      assert.ok(w.skillNameJa.length > 0);
      if (w.hitStatus) {
        assert.ok(["bleed", "frostbite", "scarlet_rot"].includes(w.hitStatus.type));
        assert.ok(w.hitStatus.amount > 0);
      }
      if (w.skillStatus) {
        assert.ok(["bleed", "frostbite", "scarlet_rot"].includes(w.skillStatus.type));
        assert.ok(w.skillStatus.amount > 0);
      }
    }

    const staff = WEAPONS["elden:glintstone_staff"];
    assert.ok(staff.altSkillNameJa);
    assert.ok((staff.altSkillCooldownSec ?? 0) > 0);
  });

  it("mobs.ts defines 3 minions and 3 bosses with valid parameters", () => {
    assert.equal(MINION_LIST.length, 3);
    assert.equal(BOSS_LIST.length, 3);
    assert.equal(Object.keys(ELDEN_MOBS).length, 6);

    for (const m of Object.values(ELDEN_MOBS)) {
      assert.equal(m.id, `elden:${m.shortId}`);
      assert.ok(m.maxHealth > 0);
      assert.ok(m.attackDamage > 0);
      assert.ok(m.runeReward > 0);
      assert.ok(m.statusResistance.bleed > 0);
      assert.ok(m.statusResistance.frostbite > 0);
      assert.ok(m.statusResistance.scarlet_rot > 0);
    }

    for (const boss of BOSS_LIST) {
      assert.ok(boss.altarBlockId?.startsWith("elden:altar_"));
      assert.ok(boss.ruinId && boss.ruinId in RUIN_CONFIGS);
      assert.ok(Array.isArray(boss.guaranteedDrops) && boss.guaranteedDrops.length > 0);
      for (const dropId of boss.guaranteedDrops) {
        assert.ok(
          dropId === "elden:golden_seed" || dropId in WEAPONS,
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

  it("structures.ts defines 4 ruins and valid loot pool aligned with mobs & weapons", () => {
    const kinds = Object.keys(RUIN_CONFIGS);
    assert.deepEqual(kinds.sort(), ["erdtree_sanctuary", "farum_azula", "small_ruin", "stormveil_gate"]);
    assert.equal(SMALL_RUIN_GRID_SIZE, 280);
    assert.equal(RUIN_TRIGGER_DISTANCE, 80);

    for (const boss of BOSS_LIST) {
      const cfg = RUIN_CONFIGS[boss.ruinId];
      assert.equal(cfg.bossId, boss.id);
      assert.equal(cfg.altarBlockId, boss.altarBlockId);
      assert.ok(typeof cfg.minSpawnDistance === "number" && typeof cfg.maxSpawnDistance === "number");
      assert.ok(cfg.minSpawnDistance < cfg.maxSpawnDistance);
    }

    assert.ok(SMALL_RUIN_LOOT_POOL.length > 0);
    for (const entry of SMALL_RUIN_LOOT_POOL) {
      assert.ok(entry.weight > 0);
      assert.ok(entry.minCount >= 1 && entry.minCount <= entry.maxCount);
      if (entry.itemId.startsWith("elden:")) {
        assert.ok(
          entry.itemId in WEAPONS ||
            entry.itemId === "elden:golden_seed" ||
            entry.itemId === "elden:site_of_grace_item",
          `Unknown elden loot item: ${entry.itemId}`
        );
      }
    }
  });
});

describe("src/scripts/world/ruinGrid.ts", () => {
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
    assert.equal(smallA1.kind, "small_ruin");
  });

  it("places all 3 boss ruins within specified distance bands from origin", () => {
    const expectedBands = {
      stormveil_gate: [380, 520],
      farum_azula: [950, 1250],
      erdtree_sanctuary: [1650, 2050],
    };

    for (const seed of [1001, 424242, 1999999999]) {
      const bosses = getBossRuinLocations(seed);
      assert.equal(bosses.length, 3);
      for (const b of bosses) {
        const [minD, maxD] = expectedBands[b.kind];
        assert.ok(minD !== undefined, `Unexpected boss ruin kind: ${b.kind}`);
        const dist = Math.hypot(b.x, b.z);
        assert.ok(
          dist >= minD && dist <= maxD,
          `Seed ${seed} ${b.kind} distance ${dist.toFixed(1)} out of [${minD}, ${maxD}]`
        );
      }
    }
  });

  it("getNearbyRuins finds boss ruins and nearby small ruins within radius", () => {
    const seed = 77777;
    const bosses = getBossRuinLocations(seed);
    const margit = bosses.find((b) => b.kind === "stormveil_gate");
    assert.ok(margit);

    const nearMargit = getNearbyRuins(seed, margit.x + 10, margit.z - 10, 80);
    assert.ok(nearMargit.some((r) => r.key === margit.key));

    const nearOrigin = getNearbyRuins(seed, 0, 0, 350);
    assert.ok(nearOrigin.some((r) => r.kind === "small_ruin"));
    for (const r of nearOrigin) {
      assert.ok(Math.hypot(r.x, r.z) <= 350 + 1e-6);
    }
  });

  it("findGuidanceTarget routes progression across bosses and small ruins", () => {
    const seed = 555123;
    const t0 = findGuidanceTarget(seed, 0, 0, [], [], "boss");
    assert.equal(t0.kind, "stormveil_gate");

    const t1 = findGuidanceTarget(seed, 0, 0, ["margit"], [], "boss");
    assert.equal(t1.kind, "farum_azula");

    const t2 = findGuidanceTarget(seed, 0, 0, ["margit", "maliketh"], [], "boss");
    assert.equal(t2.kind, "erdtree_sanctuary");

    // 全ボス撃破後は最寄りの小遺跡へ案内
    const tAllDefeated = findGuidanceTarget(
      seed,
      0,
      0,
      ["margit", "maliketh", "elden_beast"],
      [],
      "boss"
    );
    assert.equal(tAllDefeated.kind, "small_ruin");

    // small モードでは生成済み遺跡をスキップして別の未生成小遺跡を選択
    const s1 = findGuidanceTarget(seed, 0, 0, [], [], "small");
    assert.equal(s1.kind, "small_ruin");
    const s2 = findGuidanceTarget(seed, 0, 0, [], [s1.key], "small");
    assert.equal(s2.kind, "small_ruin");
    assert.notEqual(s2.key, s1.key);
  });
});
