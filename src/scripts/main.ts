import { system, world } from "@minecraft/server";
import { applyVitalityHealthBoost } from "./core/stats.ts";
import { isPlayerInitialized, setPlayerInitialized } from "./core/storage.ts";
import { giveInitialItemsIfMissing, handleUseFlask, updateFlaskLoreOnPlayer } from "./core/flask.ts";
import { tickDodgeSystem } from "./core/dodge.ts";
import { tickStatusEffects } from "./core/statusEffects.ts";
import { handleEntityDeathRunes, handlePlayerDeathRunes, tickLostRunesPickup } from "./core/runes.ts";
import { handleGraceInteract, tickGraceParticles } from "./core/grace.ts";
import { tickHudDisplay } from "./core/hud.ts";
import { tickArmorSetEffects } from "./core/armor.ts";
import { handleWeaponHitEntity, handleWeaponUse, tickWeaponEffects } from "./weapons/weaponActions.ts";
import { handleMinionDeathDrop, handleMinionHitPlayer, tickMinionAI } from "./mobs/mobAI.ts";
import {
  handleBossAltarInteract,
  handleBossDeathRewards,
  tickBossAI,
  trackBossCombatant,
} from "./mobs/bossAI.ts";
import { tickRuinGeneration } from "./world/ruinBuilder.ts";
import { handleGraceGuidanceUse } from "./world/guidance.ts";

// 早期実行フェーズ: Custom Components V2 の登録のみ実施
system.beforeEvents.startup.subscribe(({ itemComponentRegistry, blockComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("elden:weapon_skill", {
    onUse(ev) {
      if (ev.itemStack) {
        handleWeaponUse(ev.source, ev.itemStack);
      }
    },
    onHitEntity(ev) {
      handleWeaponHitEntity(ev.attackingEntity, ev.hitEntity, ev.itemStack);
    },
  });

  itemComponentRegistry.registerCustomComponent("elden:flask_crimson", {
    onUse(ev) {
      handleUseFlask(ev.source);
    },
  });

  itemComponentRegistry.registerCustomComponent("elden:grace_guidance", {
    onUse(ev) {
      handleGraceGuidanceUse(ev.source);
    },
  });

  blockComponentRegistry.registerCustomComponent("elden:site_of_grace", {
    onPlayerInteract(ev) {
      if (ev.player) {
        handleGraceInteract(ev.player, ev.block);
      }
    },
  });

  blockComponentRegistry.registerCustomComponent("elden:boss_altar", {
    onPlayerInteract(ev, customParams) {
      if (!ev.player) return;
      const params = customParams.params as { boss_id?: string } | undefined;
      const bossId = params?.boss_id;
      if (typeof bossId === "string" && bossId.length > 0) {
        handleBossAltarInteract(ev.player, ev.block, bossId);
      }
    },
  });
});

// 初回スポーン時配布 & 入場タイトル演出 & リスポーン時生命力反映
world.afterEvents.playerSpawn.subscribe((ev) => {
  const { player, initialSpawn } = ev;
  applyVitalityHealthBoost(player);

  if (initialSpawn) {
    try {
      player.onScreenDisplay.setTitle("§6§lELDEN CRAFT", {
        subtitle: "§e狭間の地へようこそ",
        fadeInDuration: 15,
        stayDuration: 55,
        fadeOutDuration: 20,
      });
      player.playSound("mob.wither.spawn", { pitch: 0.7, volume: 0.45 });
    } catch {
      // 無視
    }
  }

  if (!isPlayerInitialized(player)) {
    setPlayerInitialized(player, true);
    giveInitialItemsIfMissing(player, false);
    player.sendMessage("§6§l[Elden Craft v2.0] §r§e狭間の地へようこそ。");
    player.sendMessage("§7・§e祝福の導き§7 で遺跡探索、§b祝福メニュー§7 でレベルUP＆§6ルーンガチャ§7 が利用できます。");
    player.sendMessage("§7・§cスニーク＋ジャンプ§7 で無敵回避、武器の§b使用§7で戦技を発動できます。");
  } else if (initialSpawn) {
    updateFlaskLoreOnPlayer(player);
  }
});

// エンティティ攻撃イベント（雑魚デバフ / ボス交戦トラッキング）
world.afterEvents.entityHitEntity.subscribe((ev) => {
  const { damagingEntity, hitEntity } = ev;
  handleMinionHitPlayer(damagingEntity, hitEntity);
  trackBossCombatant(hitEntity, damagingEntity);
});

// エンティティ死亡イベント（ルーン獲得 / 落とし物 / ドロップ / ボス全員報酬）
world.afterEvents.entityDie.subscribe((ev) => {
  const { deadEntity, damageSource } = ev;
  if (deadEntity.typeId === "minecraft:player") {
    const players = world.getAllPlayers();
    const deadPlayer = players.find((p) => p.id === deadEntity.id);
    if (deadPlayer) {
      handlePlayerDeathRunes(deadPlayer);
    }
    return;
  }

  handleBossDeathRewards(deadEntity);
  handleEntityDeathRunes(deadEntity, damageSource.damagingEntity);
  handleMinionDeathDrop(deadEntity);
});

// iPadホスト向け分散ティック処理
system.runInterval(() => {
  tickDodgeSystem();
}, 2);

system.runInterval(() => {
  tickHudDisplay();
  tickBossAI();
  tickWeaponEffects();
}, 4);

system.runInterval(() => {
  tickStatusEffects();
  tickMinionAI();
  tickLostRunesPickup();
}, 10);

system.runInterval(() => {
  tickGraceParticles();
}, 15);

system.runInterval(() => {
  tickRuinGeneration();
  tickArmorSetEffects();
}, 20);
