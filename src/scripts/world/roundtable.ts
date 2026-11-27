import { Dimension, Player, system, world } from "@minecraft/server";
import {
  getRoundtableReturnLocation,
  isRoundtableBuilt,
  setRoundtableBuilt,
  setRoundtableReturnLocation,
} from "../core/storage.ts";

export const ROUNDTABLE_CENTER = { x: 0, y: 220, z: -5000 };
const ROUNDTABLE_RADIUS = 18;
const ROUNDTABLE_INSIDE_RADIUS = 45;
const BLOCKS_PER_TICK_LIMIT = 150;

interface BlockPlacement {
  dx: number;
  dy: number;
  dz: number;
  blockId: string;
}

interface NpcSpawnPoint {
  entityId: string;
  dx: number;
  dy: number;
  dz: number;
}

const ROUNDTABLE_NPCS: NpcSpawnPoint[] = [
  { entityId: "elden:npc_melina", dx: 2, dy: 1, dz: -1 },
  { entityId: "elden:npc_hewg", dx: 12, dy: 1, dz: 0 },
  { entityId: "elden:npc_roderika", dx: -8, dy: 1, dz: 8 },
  { entityId: "elden:npc_twin_maidens", dx: 0, dy: 1, dz: 12 },
  { entityId: "elden:npc_gideon", dx: -12, dy: 1, dz: 0 },
];

let roundtableBuildInProgress = false;

export function isInsideRoundtable(player: Player): boolean {
  if (!player || !player.isValid) return false;
  if (player.dimension.id !== "minecraft:overworld") return false;
  const dist = Math.hypot(
    player.location.x - ROUNDTABLE_CENTER.x,
    player.location.y - ROUNDTABLE_CENTER.y,
    player.location.z - ROUNDTABLE_CENTER.z
  );
  return dist <= ROUNDTABLE_INSIDE_RADIUS;
}

function getArrivalLocation(): { x: number; y: number; z: number } {
  return {
    x: ROUNDTABLE_CENTER.x + 0.5,
    y: ROUNDTABLE_CENTER.y + 1,
    z: ROUNDTABLE_CENTER.z - 1.5,
  };
}

function placeSafetyCore(dimension: Dimension): boolean {
  try {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        dimension.setBlockType(
          {
            x: ROUNDTABLE_CENTER.x + dx,
            y: ROUNDTABLE_CENTER.y - 1,
            z: ROUNDTABLE_CENTER.z + dz,
          },
          "minecraft:polished_blackstone"
        );
        dimension.setBlockType(
          {
            x: ROUNDTABLE_CENTER.x + dx,
            y: ROUNDTABLE_CENTER.y,
            z: ROUNDTABLE_CENTER.z + dz,
          },
          dx === 0 && dz === 0 ? "minecraft:gold_block" : "minecraft:deepslate_tiles"
        );
        for (let dy = 1; dy <= 4; dy++) {
          dimension.setBlockType(
            {
              x: ROUNDTABLE_CENTER.x + dx,
              y: ROUNDTABLE_CENTER.y + dy,
              z: ROUNDTABLE_CENTER.z + dz,
            },
            "minecraft:air"
          );
        }
      }
    }
    dimension.setBlockType(
      {
        x: ROUNDTABLE_CENTER.x,
        y: ROUNDTABLE_CENTER.y + 1,
        z: ROUNDTABLE_CENTER.z,
      },
      "elden:site_of_grace"
    );
    return true;
  } catch {
    return false;
  }
}

function pushColumn(
  placements: BlockPlacement[],
  dx: number,
  dz: number,
  fromY: number,
  toY: number,
  blockId: string
): void {
  for (let dy = fromY; dy <= toY; dy++) {
    placements.push({ dx, dy, dz, blockId });
  }
}

function createRoundtablePlacements(): BlockPlacement[] {
  const placements: BlockPlacement[] = [];
  const r = ROUNDTABLE_RADIUS;

  // 1. 基礎・床面・天井ドーム
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > r + 0.3) continue;

      // 土台（落下防止の裏打ち）
      placements.push({ dx, dy: -1, dz, blockId: "minecraft:polished_blackstone" });

      // 床装飾
      let floorId =
        (dx + dz) % 2 === 0 ? "minecraft:polished_blackstone_bricks" : "minecraft:deepslate_tiles";

      if (dist >= r - 1.3) {
        floorId = "minecraft:gilded_blackstone";
      } else if (dist <= 4.3) {
        if (dx === 0 && dz === 0) {
          floorId = "minecraft:gold_block";
        } else if (Math.abs(dist - 4.0) < 0.7) {
          floorId = "minecraft:gilded_blackstone";
        } else {
          floorId = "minecraft:smooth_quartz";
        }
      } else if ((Math.abs(dx) <= 1 || Math.abs(dz) <= 1) && dist <= r - 2.5) {
        // 4方へ伸びる深紅の絨毯通路
        floorId = Math.abs(dx) === 0 || Math.abs(dz) === 0 ? "minecraft:red_wool" : "minecraft:polished_blackstone";
      }

      placements.push({ dx, dy: 0, dz, blockId: floorId });

      // 天井（dy=9、中央は吹き抜け＋黄金シャンデリア）
      if (dist >= 4.2) {
        const roofId =
          dist >= r - 1.5
            ? "minecraft:deepslate_bricks"
            : Math.abs(dx) % 4 === 0 && Math.abs(dz) % 4 === 0
              ? "minecraft:glowstone"
              : "minecraft:polished_blackstone_bricks";
        placements.push({ dx, dy: 9, dz, blockId: roofId });
      } else {
        placements.push({ dx, dy: 10, dz, blockId: "minecraft:polished_blackstone_bricks" });
      }
    }
  }

  // 2. 外周壁（半径18m、ステンドグラス明かり取り）
  for (let deg = 0; deg < 360; deg += 3) {
    const rad = (deg * Math.PI) / 180;
    const wx = Math.round(Math.cos(rad) * r);
    const wz = Math.round(Math.sin(rad) * r);
    const isWindow = deg % 30 === 0;
    for (let dy = 1; dy <= 8; dy++) {
      let wallId = dy === 1 || dy === 8 ? "minecraft:gilded_blackstone" : "minecraft:deepslate_bricks";
      if (isWindow && dy >= 4 && dy <= 6) {
        wallId = dy === 5 ? "minecraft:yellow_stained_glass" : "minecraft:orange_stained_glass";
      }
      placements.push({ dx: wx, dy, dz: wz, blockId: wallId });
    }
  }

  // 3. 回廊の12本の大柱＆ランタン照明
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI * 2) / 12 + Math.PI / 12;
    const px = Math.round(Math.cos(angle) * 14.8);
    const pz = Math.round(Math.sin(angle) * 14.8);
    pushColumn(placements, px, pz, 1, 7, "minecraft:quartz_pillar");
    placements.push({ dx: px, dy: 8, dz: pz, blockId: "minecraft:gilded_blackstone" });
    placements.push({ dx: px, dy: 3, dz: pz, blockId: "minecraft:lantern" });
  }

  // 4. 中央の大円卓（4方向を通路として開放）＆大祝福＆シャンデリア
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2 || dist > 3.8) continue;
      if (Math.abs(dx) <= 1 || Math.abs(dz) <= 1) continue;
      placements.push({ dx, dy: 1, dz, blockId: "minecraft:dark_oak_planks" });
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) {
        placements.push({ dx, dy: 2, dz, blockId: "minecraft:lantern" });
      }
    }
  }
  placements.push({ dx: 0, dy: 1, dz: 0, blockId: "elden:site_of_grace" });

  // 中央黄金シャンデリア（dy=7..9）
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const d = Math.hypot(dx, dz);
      if (d <= 2.2) {
        if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
          placements.push({ dx, dy: 7, dz, blockId: "minecraft:lantern" });
        }
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
          placements.push({ dx, dy: 8, dz, blockId: dx === 0 && dz === 0 ? "minecraft:glowstone" : "minecraft:gold_block" });
        }
      }
    }
  }
  placements.push({ dx: 0, dy: 9, dz: 0, blockId: "minecraft:iron_bars" });

  // 5. 北翼：大暖炉 (dz = -15..-13, dx = -3..3)
  for (let dx = -3; dx <= 3; dx++) {
    pushColumn(placements, dx, -15, 1, 7, "minecraft:polished_blackstone_bricks");
    if (Math.abs(dx) <= 1) {
      placements.push({ dx, dy: 1, dz: -14, blockId: "minecraft:campfire" });
      placements.push({ dx, dy: 2, dz: -14, blockId: "minecraft:air" });
      placements.push({ dx, dy: 3, dz: -14, blockId: "minecraft:iron_bars" });
      placements.push({ dx, dy: 4, dz: -14, blockId: "minecraft:gilded_blackstone" });
    } else {
      pushColumn(placements, dx, -14, 1, 5, "minecraft:deepslate_bricks");
    }
  }
  placements.push({ dx: 0, dy: 5, dz: -14, blockId: "minecraft:gold_block" });
  placements.push({ dx: -3, dy: 2, dz: -13, blockId: "minecraft:lantern" });
  placements.push({ dx: 3, dy: 2, dz: -13, blockId: "minecraft:lantern" });

  // 6. 東翼：鍛冶師ヒューグの鍛冶場 (dx = 11..15, dz = -3..3)
  for (let dz = -3; dz <= 3; dz++) {
    placements.push({ dx: 14, dy: 0, dz, blockId: "minecraft:cobbled_deepslate" });
  }
  placements.push({ dx: 14, dy: 1, dz: 0, blockId: "minecraft:magma" });
  placements.push({ dx: 14, dy: 1, dz: -1, blockId: "minecraft:blast_furnace" });
  placements.push({ dx: 14, dy: 1, dz: 1, blockId: "minecraft:blast_furnace" });
  placements.push({ dx: 13, dy: 1, dz: -2, blockId: "minecraft:anvil" });
  placements.push({ dx: 13, dy: 1, dz: 2, blockId: "minecraft:smithing_table" });
  placements.push({ dx: 14, dy: 2, dz: -2, blockId: "minecraft:lantern" });
  placements.push({ dx: 14, dy: 2, dz: 2, blockId: "minecraft:lantern" });
  placements.push({ dx: 15, dy: 1, dz: 0, blockId: "minecraft:deepslate_bricks" });
  placements.push({ dx: 15, dy: 2, dz: 0, blockId: "minecraft:iron_bars" });

  // 7. 南西翼：調霊師ローデリカの調霊間 (dx = -11..-6, dz = 6..11)
  for (let dx = -10; dx <= -7; dx++) {
    for (let dz = 7; dz <= 10; dz++) {
      placements.push({ dx, dy: 0, dz, blockId: "minecraft:cyan_wool" });
    }
  }
  placements.push({ dx: -11, dy: 1, dz: 9, blockId: "minecraft:amethyst_block" });
  placements.push({ dx: -11, dy: 2, dz: 9, blockId: "minecraft:soul_lantern" });
  placements.push({ dx: -9, dy: 1, dz: 11, blockId: "minecraft:sea_lantern" });
  placements.push({ dx: -7, dy: 1, dz: 11, blockId: "minecraft:lectern" });

  // 8. 南翼：双子の老婆の間 (dx = -3..3, dz = 11..15)
  for (let dx = -3; dx <= 3; dx++) {
    placements.push({ dx, dy: 0, dz: 14, blockId: "minecraft:gold_block" });
  }
  placements.push({ dx: -2, dy: 1, dz: 14, blockId: "minecraft:emerald_block" });
  placements.push({ dx: 2, dy: 1, dz: 14, blockId: "minecraft:emerald_block" });
  placements.push({ dx: -2, dy: 2, dz: 14, blockId: "minecraft:lantern" });
  placements.push({ dx: 2, dy: 2, dz: 14, blockId: "minecraft:lantern" });
  placements.push({ dx: 0, dy: 1, dz: 14, blockId: "minecraft:chest" });
  placements.push({ dx: -1, dy: 1, dz: 14, blockId: "minecraft:lectern" });
  placements.push({ dx: 1, dy: 1, dz: 14, blockId: "minecraft:lectern" });

  // 9. 西翼：百智卿ギデオンの書斎 (dx = -15..-11, dz = -4..4)
  for (let dz = -3; dz <= 3; dz++) {
    pushColumn(placements, -15, dz, 1, 3, "minecraft:bookshelf");
  }
  pushColumn(placements, -14, -4, 1, 3, "minecraft:bookshelf");
  pushColumn(placements, -14, 4, 1, 3, "minecraft:bookshelf");
  placements.push({ dx: -14, dy: 1, dz: 0, blockId: "minecraft:enchanting_table" });
  placements.push({ dx: -14, dy: 1, dz: -2, blockId: "minecraft:lectern" });
  placements.push({ dx: -14, dy: 1, dz: 2, blockId: "minecraft:lectern" });
  placements.push({ dx: -14, dy: 4, dz: -2, blockId: "minecraft:lantern" });
  placements.push({ dx: -14, dy: 4, dz: 2, blockId: "minecraft:lantern" });

  // 10. 室内各所の補助照明（湧き潰し）
  const extraLights: Array<[number, number, number]> = [
    [7, 1, -7],
    [-7, 1, -7],
    [7, 1, 7],
    [-7, 1, 6],
    [0, 1, -9],
    [0, 1, 9],
    [9, 1, 0],
    [-9, 1, 0],
  ];
  for (const [lx, ly, lz] of extraLights) {
    placements.push({ dx: lx, dy: ly, dz: lz, blockId: "minecraft:lantern" });
  }

  return placements;
}

export function ensureRoundtableNpcs(dimension: Dimension): void {
  for (const npc of ROUNDTABLE_NPCS) {
    const spawnLoc = {
      x: ROUNDTABLE_CENTER.x + npc.dx + 0.5,
      y: ROUNDTABLE_CENTER.y + npc.dy,
      z: ROUNDTABLE_CENTER.z + npc.dz + 0.5,
    };
    try {
      const existing = dimension.getEntities({
        location: ROUNDTABLE_CENTER,
        maxDistance: ROUNDTABLE_INSIDE_RADIUS,
        type: npc.entityId,
      });
      if (existing.length === 0) {
        dimension.spawnEntity(npc.entityId, spawnLoc);
      }
    } catch {
      // 未ロードチャンクや未登録エンティティ時は無視
    }
  }
}

function* buildRoundtableJob(dimension: Dimension): Generator<void, void, void> {
  try {
    // テレポート直後のチャンクロードを待機
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const probe = dimension.getBlock(ROUNDTABLE_CENTER);
        if (probe !== undefined) break;
      } catch {
        // ロード待ち
      }
      yield;
    }

    placeSafetyCore(dimension);

    // 万一ロード待ち中に高度が下がったプレイヤーを安全座標へ戻す
    const arrival = getArrivalLocation();
    for (const p of world.getAllPlayers()) {
      if (
        p.isValid &&
        p.dimension.id === dimension.id &&
        Math.hypot(p.location.x - ROUNDTABLE_CENTER.x, p.location.z - ROUNDTABLE_CENTER.z) <= 24 &&
        p.location.y < ROUNDTABLE_CENTER.y
      ) {
        try {
          p.teleport(arrival, { dimension, checkForBlocks: false });
        } catch {
          // 無視
        }
      }
    }

    const r = ROUNDTABLE_RADIUS;
    let ops = 0;

    // 内部空間クリア (dy = 1..9)
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) > r + 0.3) continue;
        for (let dy = 1; dy <= 9; dy++) {
          const loc = {
            x: ROUNDTABLE_CENTER.x + dx,
            y: ROUNDTABLE_CENTER.y + dy,
            z: ROUNDTABLE_CENTER.z + dz,
          };
          try {
            const existing = dimension.getBlock(loc);
            if (existing && !existing.isAir) {
              // 中央の祝福は維持
              if (dx === 0 && dy === 1 && dz === 0 && existing.typeId === "elden:site_of_grace") {
                continue;
              }
              dimension.setBlockType(loc, "minecraft:air");
              ops++;
              if (ops >= BLOCKS_PER_TICK_LIMIT) {
                ops = 0;
                yield;
              }
            }
          } catch {
            // 無視
          }
        }
      }
    }

    const placements = createRoundtablePlacements();
    for (const p of placements) {
      const loc = {
        x: ROUNDTABLE_CENTER.x + p.dx,
        y: ROUNDTABLE_CENTER.y + p.dy,
        z: ROUNDTABLE_CENTER.z + p.dz,
      };
      try {
        dimension.setBlockType(loc, p.blockId);
      } catch {
        // 無視
      }
      ops++;
      if (ops >= BLOCKS_PER_TICK_LIMIT) {
        ops = 0;
        yield;
      }
    }

    ensureRoundtableNpcs(dimension);
    setRoundtableBuilt(true);

    for (const p of world.getAllPlayers()) {
      if (isInsideRoundtable(p)) {
        try {
          p.dimension.spawnParticle("elden:grace_aura", {
            x: ROUNDTABLE_CENTER.x + 0.5,
            y: ROUNDTABLE_CENTER.y + 1.5,
            z: ROUNDTABLE_CENTER.z + 0.5,
          });
          p.playSound("random.levelup", { pitch: 1.15, volume: 0.85 });
          p.sendMessage("§6§l[円卓] §r§e円卓の大広間と5人の導き手が姿を現した。");
        } catch {
          // 無視
        }
      }
    }
  } finally {
    roundtableBuildInProgress = false;
  }
}

export function teleportToRoundtable(player: Player): void {
  if (!player || !player.isValid) return;

  if (!isInsideRoundtable(player)) {
    setRoundtableReturnLocation(player, {
      dimensionId: player.dimension.id,
      x: player.location.x,
      y: player.location.y,
      z: player.location.z,
    });
  }

  const overworld = world.getDimension("overworld");
  const arrival = getArrivalLocation();
  const faceCenter = {
    x: ROUNDTABLE_CENTER.x + 0.5,
    y: ROUNDTABLE_CENTER.y + 1,
    z: ROUNDTABLE_CENTER.z + 0.5,
  };

  if (!isRoundtableBuilt()) {
    placeSafetyCore(overworld);
    try {
      player.addEffect("slow_falling", 60, { amplifier: 0, showParticles: false });
    } catch {
      // 無視
    }
    try {
      player.teleport(arrival, {
        dimension: overworld,
        checkForBlocks: false,
        facingLocation: faceCenter,
      });
      overworld.spawnParticle("elden:grace_aura", arrival);
      player.playSound("mob.endermen.portal", { pitch: 1.05, volume: 0.9 });
      player.sendMessage("§6§l[円卓] §r§e円卓（Roundtable Hold）へ導かれた。空間を構築中…");
    } catch {
      player.sendMessage("§c円卓への移動に失敗しました。");
      return;
    }

    if (!roundtableBuildInProgress) {
      roundtableBuildInProgress = true;
      system.runJob(buildRoundtableJob(overworld));
    }
    return;
  }

  try {
    player.teleport(arrival, {
      dimension: overworld,
      checkForBlocks: false,
      facingLocation: faceCenter,
    });
    overworld.spawnParticle("elden:grace_aura", arrival);
    player.playSound("mob.endermen.portal", { pitch: 1.1, volume: 0.9 });
    player.sendMessage("§6§l[円卓] §r§e円卓（Roundtable Hold）へ移動した。");
    system.runTimeout(() => {
      ensureRoundtableNpcs(overworld);
    }, 5);
  } catch {
    player.sendMessage("§c円卓への移動に失敗しました。");
  }
}

export function returnFromRoundtable(player: Player): void {
  if (!player || !player.isValid) return;

  const saved = getRoundtableReturnLocation(player);
  if (saved) {
    try {
      const targetDim = world.getDimension(saved.dimensionId);
      player.teleport(
        { x: saved.x, y: saved.y, z: saved.z },
        { dimension: targetDim, checkForBlocks: false }
      );
      setRoundtableReturnLocation(player, null);
      targetDim.spawnParticle("elden:grace_aura", {
        x: saved.x,
        y: saved.y + 0.8,
        z: saved.z,
      });
      player.playSound("mob.endermen.portal", { pitch: 0.95, volume: 0.9 });
      player.sendMessage("§a元の場所へ帰還した。");
      return;
    } catch {
      // 保存先ディメンションへの復帰失敗時はフォールバックへ
    }
  }

  const overworld = world.getDimension("overworld");
  const playerSpawn = player.getSpawnPoint();
  if (
    playerSpawn &&
    playerSpawn.dimension.id === overworld.id &&
    Math.hypot(
      playerSpawn.x - ROUNDTABLE_CENTER.x,
      playerSpawn.y - ROUNDTABLE_CENTER.y,
      playerSpawn.z - ROUNDTABLE_CENTER.z
    ) > ROUNDTABLE_INSIDE_RADIUS
  ) {
    try {
      player.teleport(
        { x: playerSpawn.x + 0.5, y: playerSpawn.y, z: playerSpawn.z + 0.5 },
        { dimension: overworld, checkForBlocks: false }
      );
      player.playSound("mob.endermen.portal", { pitch: 0.95, volume: 0.9 });
      player.sendMessage("§a登録された祝福（リスポーン地点）へ帰還した。");
      return;
    } catch {
      // フォールバック続行
    }
  }

  const def = world.getDefaultSpawnLocation();
  let targetY = def.y;
  if (targetY > 319 || targetY < -64) {
    try {
      const top = overworld.getTopmostBlock({ x: def.x, z: def.z });
      targetY = top ? top.y + 1 : 80;
    } catch {
      targetY = 80;
      try {
        player.addEffect("slow_falling", 100, { amplifier: 0, showParticles: false });
      } catch {
        // 無視
      }
    }
  }

  try {
    player.teleport(
      { x: def.x + 0.5, y: targetY, z: def.z + 0.5 },
      { dimension: overworld, checkForBlocks: false }
    );
    player.playSound("mob.endermen.portal", { pitch: 0.95, volume: 0.9 });
    player.sendMessage("§aワールドの初期スポーン付近へ帰還した。");
  } catch {
    player.sendMessage("§c帰還先へのテレポートに失敗しました。");
  }
}
