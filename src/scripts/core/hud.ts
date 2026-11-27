import { world } from "@minecraft/server";
import { WEAPONS } from "../../definitions/weapons.ts";
import { getWeaponCooldownRemainingSec } from "../weapons/weaponActions.ts";
import { getEquippedArmorBonus } from "./armor.ts";
import { getRecentCriticalBanner, hasStanceBrokenTargetInSight } from "./critical.ts";
import { getIncantationCooldownRemainingSec, getSelectedIncantationLabel } from "./incantations.ts";
import { getPlayerStatusSummary } from "./statusEffects.ts";
import { getFlaskState, getPlayerStats } from "./storage.ts";
import { getWeaponUpgradeLevel } from "./upgrade.ts";

export function tickHudDisplay(): void {
  for (const player of world.getAllPlayers()) {
    if (!player.isValid) continue;

    // 致命の一撃直後は専用バナーを短時間優先表示する
    const critBanner = getRecentCriticalBanner(player);
    if (critBanner) {
      try {
        player.onScreenDisplay.setActionBar(critBanner);
      } catch {
        // 無視
      }
      continue;
    }

    const stats = getPlayerStats(player);
    const flask = getFlaskState(player);

    let skillSection = "§b戦技: §7なし";
    let heldWeaponId: string | undefined;
    try {
      const inv = player.getComponent("minecraft:inventory")?.container;
      const heldItem = inv?.getItem(player.selectedSlotIndex);
      heldWeaponId = heldItem?.typeId;
      const weapon = heldWeaponId ? WEAPONS[heldWeaponId] : undefined;

      if (weapon) {
        if (weapon.id === "elden:golden_order_seal") {
          const incLabel = getSelectedIncantationLabel(player);
          const incCd = getIncantationCooldownRemainingSec(player);
          const stateText = incCd > 0 ? `§e${incLabel} (${incCd.toFixed(1)}s)` : `§a${incLabel} (OK)`;
          skillSection = `§d祈祷: ${stateText}`;
        } else {
          const useAlt = Boolean(weapon.altSkillNameJa && player.isSneaking);
          const skillName = useAlt ? weapon.altSkillNameJa! : weapon.skillNameJa;
          const upgradeLv = getWeaponUpgradeLevel(heldItem);
          const upgradeTag = upgradeLv > 0 ? ` +${upgradeLv}` : "";
          const cdQueryId = useAlt ? `${weapon.id}:alt` : weapon.id;
          const cdSec = getWeaponCooldownRemainingSec(player, cdQueryId);

          const stateText =
            cdSec > 0
              ? `§e${skillName}${upgradeTag} (${cdSec.toFixed(1)}s)`
              : `§a${skillName}${upgradeTag} (OK)`;
          skillSection = `§b戦技: ${stateText}`;
        }
      }
    } catch {
      // インベントリ参照失敗時はデフォルト表示
    }

    const isCriticalReady =
      heldWeaponId === "elden:misericorde" || hasStanceBrokenTargetInSight(player, 4.0);
    const statusSummary = getPlayerStatusSummary(player);
    const armorBonus = getEquippedArmorBonus(player);
    const baseLine = `§6Lv.${stats.level} §f| §eルーン: ${stats.runes.toLocaleString()} §f| §c聖杯瓶: ${flask.charges}/${flask.maxCharges} §f| ${skillSection}`;
    let fullLine = isCriticalReady ? `§6[致命可] ${baseLine}` : baseLine;
    if (statusSummary.length > 0) {
      fullLine = `${fullLine} §f| ${statusSummary}`;
    }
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
