import { world } from "@minecraft/server";
import { WEAPONS } from "../../definitions/weapons.ts";
import { getWeaponCooldownRemainingSec } from "../weapons/weaponActions.ts";
import { getEquippedArmorBonus } from "./armor.ts";
import { getPlayerStatusSummary } from "./statusEffects.ts";
import { getFlaskState, getPlayerStats } from "./storage.ts";

export function tickHudDisplay(): void {
  for (const player of world.getAllPlayers()) {
    if (!player.isValid) continue;

    const stats = getPlayerStats(player);
    const flask = getFlaskState(player);

    let skillText = "§7なし";
    try {
      const inv = player.getComponent("minecraft:inventory")?.container;
      const heldItem = inv?.getItem(player.selectedSlotIndex);
      const weapon = heldItem ? WEAPONS[heldItem.typeId] : undefined;

      if (weapon) {
        const useAlt = Boolean(weapon.altSkillNameJa && player.isSneaking);
        const skillName = useAlt ? weapon.altSkillNameJa! : weapon.skillNameJa;
        const cdQueryId = useAlt ? `${weapon.id}:alt` : weapon.id;
        const cdSec = getWeaponCooldownRemainingSec(player, cdQueryId);

        skillText =
          cdSec > 0
            ? `§e${skillName} (${cdSec.toFixed(1)}s)`
            : `§a${skillName} (OK)`;
      }
    } catch {
      // インベントリ参照失敗時はデフォルト表示
    }

    const statusSummary = getPlayerStatusSummary(player);
    const armorBonus = getEquippedArmorBonus(player);
    const baseLine = `§6Lv.${stats.level} §f| §eルーン: ${stats.runes.toLocaleString()} §f| §c聖杯瓶: ${flask.charges}/${flask.maxCharges} §f| §b戦技: ${skillText}`;
    let fullLine = statusSummary.length > 0 ? `${baseLine} §f| ${statusSummary}` : baseLine;
    if (armorBonus.piecesCount >= 4 && armorBonus.shortTag.length > 0) {
      fullLine = `${fullLine} §f| ${armorBonus.shortTag}`;
    }

    try {
      player.onScreenDisplay.setActionBar(fullLine);
    } catch {
      // 無視
    }
  }
}
