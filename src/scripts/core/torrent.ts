import {
  Entity,
  EntityRideableComponent,
  Player,
  system,
  world,
} from "@minecraft/server";

const TORRENT_ENTITY_ID = "elden:torrent";
const KEY_TORRENT_OWNER = "elden:torrent_owner";
const IDLE_DESPAWN_TICKS = 20 * 25; // 騎乗解除後25秒で自動帰還
const MAX_IDLE_DISTANCE = 28;

interface ActiveTorrentState {
  entityId: string;
  dismountedTick: number;
}

const activeTorrentByOwner = new Map<string, ActiveTorrentState>();

function safeSummonParticle(entity: Entity): void {
  try {
    entity.dimension.spawnParticle("elden:spirit_summon", {
      x: entity.location.x,
      y: entity.location.y + 0.9,
      z: entity.location.z,
    });
  } catch {
    // 無視
  }
}

function findOwnedTorrent(player: Player): Entity | null {
  const state = activeTorrentByOwner.get(player.id);
  if (state) {
    try {
      const ent = world.getEntity(state.entityId);
      if (ent && ent.isValid && ent.typeId === TORRENT_ENTITY_ID) {
        return ent;
      }
    } catch {
      // 無視
    }
  }

  // スクリプト再読込対策：近傍に自分のトレントがいれば再取得
  try {
    const nearby = player.dimension.getEntities({
      type: TORRENT_ENTITY_ID,
      location: player.location,
      maxDistance: 36,
    });
    for (const ent of nearby) {
      if (!ent.isValid) continue;
      if (ent.getDynamicProperty(KEY_TORRENT_OWNER) === player.id) {
        activeTorrentByOwner.set(player.id, { entityId: ent.id, dismountedTick: 0 });
        return ent;
      }
    }
  } catch {
    // 無視
  }

  return null;
}

function tryMountTorrent(player: Player, torrent: Entity): void {
  try {
    if (!player.isValid || !torrent.isValid) return;
    const rideable = torrent.getComponent("minecraft:rideable") as
      | EntityRideableComponent
      | undefined;
    rideable?.addRider(player);
  } catch {
    // 無視
  }
}

export function handleTorrentWhistleUse(player: Player): void {
  if (!player || !player.isValid) return;

  const existing = findOwnedTorrent(player);
  if (existing) {
    safeSummonParticle(existing);
    try {
      existing.dimension.playSound("mob.phantom.flap", existing.location, {
        pitch: 0.9,
        volume: 0.75,
      });
      existing.remove();
    } catch {
      // 無視
    }
    activeTorrentByOwner.delete(player.id);
    player.sendMessage("§b[霊馬トレント] §r§7トレントを還した。");
    return;
  }

  try {
    const torrent = player.dimension.spawnEntity(TORRENT_ENTITY_ID, {
      x: player.location.x,
      y: player.location.y,
      z: player.location.z,
    });
    torrent.nameTag = "§b霊馬トレント";
    torrent.setDynamicProperty(KEY_TORRENT_OWNER, player.id);

    activeTorrentByOwner.set(player.id, {
      entityId: torrent.id,
      dismountedTick: 0,
    });

    safeSummonParticle(torrent);
    player.dimension.spawnParticle("elden:grace_aura", {
      x: player.location.x,
      y: player.location.y + 0.6,
      z: player.location.z,
    });
    player.playSound("mob.horse.ambient", { pitch: 1.15, volume: 0.85 });
    player.playSound("random.orb", { pitch: 1.3, volume: 0.6 });

    tryMountTorrent(player, torrent);
    system.runTimeout(() => {
      if (player.isValid && torrent.isValid) {
        const rideable = torrent.getComponent("minecraft:rideable") as
          | EntityRideableComponent
          | undefined;
        if (rideable && rideable.getRiders().length === 0) {
          tryMountTorrent(player, torrent);
        }
      }
    }, 1);

    player.sendMessage("§b§l[霊馬トレント] §r§e霊馬の指笛でトレントを呼び出した！");
  } catch {
    player.sendMessage("§c霊馬トレントを呼び出せませんでした。");
  }
}

export function tickTorrent(): void {
  const now = system.currentTick;
  const players = world.getAllPlayers();
  const playerMap = new Map<string, Player>(players.map((p) => [p.id, p]));

  for (const [ownerId, state] of activeTorrentByOwner.entries()) {
    let torrent: Entity | undefined;
    try {
      torrent = world.getEntity(state.entityId);
    } catch {
      activeTorrentByOwner.delete(ownerId);
      continue;
    }

    if (!torrent || !torrent.isValid) {
      activeTorrentByOwner.delete(ownerId);
      continue;
    }

    const owner = playerMap.get(ownerId);
    if (!owner || !owner.isValid) {
      safeSummonParticle(torrent);
      try {
        torrent.remove();
      } catch {
        // 無視
      }
      activeTorrentByOwner.delete(ownerId);
      continue;
    }

    let riderCount = 0;
    try {
      const rideable = torrent.getComponent("minecraft:rideable") as
        | EntityRideableComponent
        | undefined;
      riderCount = rideable ? rideable.getRiders().length : 0;
    } catch {
      riderCount = 0;
    }

    if (riderCount > 0) {
      state.dismountedTick = 0;
      continue;
    }

    if (state.dismountedTick === 0) {
      state.dismountedTick = now;
    }

    const dist =
      torrent.dimension.id === owner.dimension.id
        ? Math.hypot(
            torrent.location.x - owner.location.x,
            torrent.location.y - owner.location.y,
            torrent.location.z - owner.location.z
          )
        : Infinity;

    if (dist > MAX_IDLE_DISTANCE) {
      safeSummonParticle(torrent);
      try {
        torrent.remove();
      } catch {
        // 無視
      }
      activeTorrentByOwner.delete(ownerId);
      owner.sendMessage("§7[霊馬トレント] 離れたため霊界へ戻った。");
      continue;
    }

    if (now - state.dismountedTick >= IDLE_DESPAWN_TICKS) {
      safeSummonParticle(torrent);
      try {
        torrent.remove();
      } catch {
        // 無視
      }
      activeTorrentByOwner.delete(ownerId);
      owner.sendMessage("§7[霊馬トレント] 一定時間経過のため霊界へ戻った。");
    }
  }
}
