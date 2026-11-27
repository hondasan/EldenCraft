import { Player, system } from "@minecraft/server";
import { getDefeatedBosses, getGeneratedRuins, getWorldSeed } from "../core/storage.ts";
import { findGuidanceTarget } from "./ruinGrid.ts";

const GUIDANCE_COOLDOWN_TICKS = 20;
const GUIDANCE_DISTANCE_METERS = 25;
const guidanceCooldownUntil = new Map<string, number>();

const COMPASS_8_DIRECTIONS = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"] as const;

function getCompassDirectionJa(dx: number, dz: number): string {
  // Minecraft座標: -Z=北, +X=東, +Z=南, -X=西
  const angleRad = Math.atan2(dx, -dz);
  const normalized = (angleRad + Math.PI * 2) % (Math.PI * 2);
  const sector = Math.round(normalized / (Math.PI / 4)) % 8;
  return COMPASS_8_DIRECTIONS[sector];
}

export function handleGraceGuidanceUse(player: Player): void {
  const now = system.currentTick;
  if (now < (guidanceCooldownUntil.get(player.id) ?? 0)) return;
  guidanceCooldownUntil.set(player.id, now + GUIDANCE_COOLDOWN_TICKS);

  const seed = getWorldSeed();
  const defeatedBosses = getDefeatedBosses(player);
  const generatedRuins = getGeneratedRuins();
  const mode: "boss" | "small" = player.isSneaking ? "small" : "boss";

  const px = player.location.x;
  const py = player.location.y;
  const pz = player.location.z;

  const target = findGuidanceTarget(seed, px, pz, defeatedBosses, generatedRuins, mode);
  const dx = target.x - px;
  const dz = target.z - pz;
  const distance = Math.round(Math.hypot(dx, dz));
  const dirLabel = distance <= 3 ? "足元付近" : getCompassDirectionJa(dx, dz);

  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;

  const dimension = player.dimension;
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const stepRatio = i / steps;
    const distAlong = GUIDANCE_DISTANCE_METERS * stepRatio;
    const arcLift = Math.sin(stepRatio * Math.PI) * 1.4;
    const spawnLoc = {
      x: px + nx * distAlong,
      y: py + 1.2 + arcLift,
      z: pz + nz * distAlong,
    };

    system.runTimeout(() => {
      if (!player.isValid) return;
      try {
        dimension.spawnParticle("elden:grace_guidance", spawnLoc);
      } catch {
        // 未ロードチャンク先は無視
      }
    }, i - 1);
  }

  try {
    player.playSound("random.orb", { pitch: 1.2, volume: 0.9 });
    player.playSound("note.pling", { pitch: 1.5, volume: 0.65 });
  } catch {
    // 無視
  }

  const modeTag = mode === "small" ? "未踏の小遺跡" : "導きの先";
  player.sendMessage(
    `§6§l[祝福の導き] §r§e${modeTag}: §f${target.nameJa} §7（方角: §b${dirLabel} §7/ 距離: §a約${distance}m§7）`
  );
}
