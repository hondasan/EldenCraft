import { Player, system } from "@minecraft/server";
import { getDodgeCooldownTicks } from "./stats.ts";
import { getPlayerStats } from "./storage.ts";

const dodgeCooldownUntil = new Map<string, number>();
const dodgeInvulnUntil = new Map<string, number>();
const wasJumpingMap = new Map<string, boolean>();

export function isPlayerInvulnerable(player: Player): boolean {
  const until = dodgeInvulnUntil.get(player.id) ?? 0;
  return system.currentTick <= until;
}

export function tickDodgeSystem(): void {
  const now = system.currentTick;
  for (const player of worldPlayers()) {
    const isJumping = player.isJumping;
    const prevJumping = wasJumpingMap.get(player.id) ?? false;
    wasJumpingMap.set(player.id, isJumping);

    // スニーク＋ジャンプの立ち上がり瞬間を検出
    if (!player.isSneaking || !isJumping || prevJumping) continue;

    const cdUntil = dodgeCooldownUntil.get(player.id) ?? 0;
    if (now < cdUntil) continue;

    const stats = getPlayerStats(player);
    const cdTicks = getDodgeCooldownTicks(stats);
    dodgeCooldownUntil.set(player.id, now + cdTicks);
    dodgeInvulnUntil.set(player.id, now + 9); // 0.45秒の無敵時間

    const view = player.getViewDirection();
    const horizLen = Math.hypot(view.x, view.z) || 1;
    const nx = view.x / horizLen;
    const nz = view.z / horizLen;

    try {
      player.applyKnockback({ x: nx * 1.65, z: nz * 1.65 }, 0.16);
      player.dimension.spawnParticle("elden:dodge_trail", {
        x: player.location.x,
        y: player.location.y + 0.6,
        z: player.location.z,
      });
      player.playSound("mob.phantom.flap", { pitch: 1.5, volume: 0.7 });
    } catch {
      // 無視
    }
  }
}

export function getDodgeCooldownRemainingSec(player: Player): number {
  const until = dodgeCooldownUntil.get(player.id) ?? 0;
  const rem = until - system.currentTick;
  return rem > 0 ? Math.ceil((rem / 20) * 10) / 10 : 0;
}

import { world } from "@minecraft/server";
function worldPlayers(): Player[] {
  return world.getAllPlayers();
}
