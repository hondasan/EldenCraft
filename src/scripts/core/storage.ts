import { Player, world } from "@minecraft/server";

export interface PlayerStats {
  level: number;
  runes: number;
  vig: number;
  str: number;
  dex: number;
  int: number;
}

export interface FlaskState {
  charges: number;
  maxCharges: number;
}

export interface DroppedRunesState {
  amount: number;
  dimensionId: string;
  x: number;
  y: number;
  z: number;
}

export interface GracePoint {
  id: string;
  name: string;
  dimensionId: string;
  x: number;
  y: number;
  z: number;
}

export const DEFAULT_STATS: PlayerStats = {
  level: 1,
  runes: 0,
  vig: 10,
  str: 10,
  dex: 10,
  int: 10,
};

export const DEFAULT_FLASK: FlaskState = {
  charges: 3,
  maxCharges: 3,
};

const KEY_STATS = "elden:stats";
const KEY_FLASK = "elden:flask";
const KEY_DROPPED_RUNES = "elden:dropped_runes";
const KEY_GRACES = "elden:graces";
const KEY_DEFEATED_BOSSES = "elden:defeated_bosses";
const KEY_INITIALIZED = "elden:initialized";
const KEY_WORLD_SEED = "elden:world_seed";
const KEY_GENERATED_RUINS = "elden:generated_ruins";

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || raw.length === 0) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getPlayerStats(player: Player): PlayerStats {
  const parsed = parseJson<Partial<PlayerStats>>(player.getDynamicProperty(KEY_STATS), {});
  return {
    level: parsed.level ?? DEFAULT_STATS.level,
    runes: parsed.runes ?? DEFAULT_STATS.runes,
    vig: parsed.vig ?? DEFAULT_STATS.vig,
    str: parsed.str ?? DEFAULT_STATS.str,
    dex: parsed.dex ?? DEFAULT_STATS.dex,
    int: parsed.int ?? DEFAULT_STATS.int,
  };
}

export function setPlayerStats(player: Player, stats: PlayerStats): void {
  player.setDynamicProperty(KEY_STATS, JSON.stringify(stats));
}

export function getFlaskState(player: Player): FlaskState {
  const parsed = parseJson<Partial<FlaskState>>(player.getDynamicProperty(KEY_FLASK), {});
  const maxCharges = Math.max(3, Math.min(10, parsed.maxCharges ?? DEFAULT_FLASK.maxCharges));
  const charges = Math.max(0, Math.min(maxCharges, parsed.charges ?? maxCharges));
  return { charges, maxCharges };
}

export function setFlaskState(player: Player, flask: FlaskState): void {
  player.setDynamicProperty(KEY_FLASK, JSON.stringify(flask));
}

export function getDroppedRunes(player: Player): DroppedRunesState | null {
  const parsed = parseJson<DroppedRunesState | null>(player.getDynamicProperty(KEY_DROPPED_RUNES), null);
  if (!parsed || typeof parsed.amount !== "number" || parsed.amount <= 0) return null;
  return parsed;
}

export function setDroppedRunes(player: Player, dropped: DroppedRunesState | null): void {
  player.setDynamicProperty(KEY_DROPPED_RUNES, dropped ? JSON.stringify(dropped) : "");
}

export function getPlayerGraces(player: Player): GracePoint[] {
  const parsed = parseJson<GracePoint[]>(player.getDynamicProperty(KEY_GRACES), []);
  return Array.isArray(parsed) ? parsed : [];
}

export function setPlayerGraces(player: Player, graces: GracePoint[]): void {
  player.setDynamicProperty(KEY_GRACES, JSON.stringify(graces));
}

export function getDefeatedBosses(player: Player): string[] {
  const parsed = parseJson<string[]>(player.getDynamicProperty(KEY_DEFEATED_BOSSES), []);
  return Array.isArray(parsed) ? parsed : [];
}

export function addDefeatedBoss(player: Player, bossId: string): void {
  const current = getDefeatedBosses(player);
  if (!current.includes(bossId)) {
    current.push(bossId);
    player.setDynamicProperty(KEY_DEFEATED_BOSSES, JSON.stringify(current));
  }
}

export function isPlayerInitialized(player: Player): boolean {
  return player.getDynamicProperty(KEY_INITIALIZED) === true;
}

export function setPlayerInitialized(player: Player, value = true): void {
  player.setDynamicProperty(KEY_INITIALIZED, value);
}

export function getWorldSeed(): number {
  const existing = world.getDynamicProperty(KEY_WORLD_SEED);
  if (typeof existing === "number" && Number.isFinite(existing)) {
    return existing;
  }
  const created = Math.floor(Math.random() * 2147483640) + 1000;
  world.setDynamicProperty(KEY_WORLD_SEED, created);
  return created;
}

export function getGeneratedRuins(): string[] {
  const parsed = parseJson<string[]>(world.getDynamicProperty(KEY_GENERATED_RUINS), []);
  return Array.isArray(parsed) ? parsed : [];
}

export function markRuinGenerated(ruinKey: string): void {
  const list = getGeneratedRuins();
  if (!list.includes(ruinKey)) {
    list.push(ruinKey);
    world.setDynamicProperty(KEY_GENERATED_RUINS, JSON.stringify(list));
  }
}

const KEY_GACHA_PITY = "elden:gacha_pity";

export function getGachaPity(player: Player): number {
  const raw = player.getDynamicProperty(KEY_GACHA_PITY);
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  return 0;
}

export function setGachaPity(player: Player, pity: number): void {
  player.setDynamicProperty(KEY_GACHA_PITY, Math.max(0, Math.floor(pity)));
}

const KEY_LEARNED_INCANTATIONS = "elden:learned_incantations";
const KEY_SELECTED_INCANTATION = "elden:selected_incantation";
const KEY_OWNED_TALISMANS = "elden:owned_talismans";
const KEY_EQUIPPED_TALISMANS = "elden:equipped_talismans";
const KEY_OWNED_SPIRITS = "elden:owned_spirits";
const KEY_SELECTED_SPIRIT = "elden:selected_spirit";
const KEY_SPIRIT_LEVEL = "elden:spirit_level";
const KEY_ROUNDTABLE_RETURN = "elden:roundtable_return";
const KEY_NPC_FLAGS = "elden:npc_flags";
const KEY_ROUNDTABLE_BUILT = "elden:roundtable_built";

export interface ReturnLocationState {
  dimensionId: string;
  x: number;
  y: number;
  z: number;
}

export function getLearnedIncantations(player: Player): string[] {
  const defaults = ["lightning_spear", "blessing_of_erdtree"];
  const parsed = parseJson<string[]>(player.getDynamicProperty(KEY_LEARNED_INCANTATIONS), defaults);
  const list = Array.isArray(parsed) && parsed.length > 0 ? parsed : defaults;
  for (const d of defaults) {
    if (!list.includes(d)) list.push(d);
  }
  return list;
}

export function addLearnedIncantation(player: Player, incantationId: string): boolean {
  const list = getLearnedIncantations(player);
  if (list.includes(incantationId)) return false;
  list.push(incantationId);
  player.setDynamicProperty(KEY_LEARNED_INCANTATIONS, JSON.stringify(list));
  return true;
}

export function getSelectedIncantation(player: Player): string {
  const learned = getLearnedIncantations(player);
  const raw = player.getDynamicProperty(KEY_SELECTED_INCANTATION);
  if (typeof raw === "string" && learned.includes(raw)) return raw;
  return learned[0];
}

export function setSelectedIncantation(player: Player, incantationId: string): void {
  player.setDynamicProperty(KEY_SELECTED_INCANTATION, incantationId);
}

export function getOwnedTalismans(player: Player): string[] {
  const parsed = parseJson<string[]>(player.getDynamicProperty(KEY_OWNED_TALISMANS), []);
  return Array.isArray(parsed) ? parsed : [];
}

export function addOwnedTalisman(player: Player, talismanId: string): boolean {
  const list = getOwnedTalismans(player);
  if (list.includes(talismanId)) return false;
  list.push(talismanId);
  player.setDynamicProperty(KEY_OWNED_TALISMANS, JSON.stringify(list));
  return true;
}

export function getEquippedTalismans(player: Player): string[] {
  const owned = getOwnedTalismans(player);
  const parsed = parseJson<string[]>(player.getDynamicProperty(KEY_EQUIPPED_TALISMANS), []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((id) => owned.includes(id)).slice(0, 4);
}

export function setEquippedTalismans(player: Player, ids: string[]): void {
  const unique = Array.from(new Set(ids)).slice(0, 4);
  player.setDynamicProperty(KEY_EQUIPPED_TALISMANS, JSON.stringify(unique));
}

export function getOwnedSpirits(player: Player): string[] {
  const parsed = parseJson<string[]>(player.getDynamicProperty(KEY_OWNED_SPIRITS), ["wolves"]);
  const list = Array.isArray(parsed) && parsed.length > 0 ? parsed : ["wolves"];
  if (!list.includes("wolves")) list.unshift("wolves");
  return list;
}

export function addOwnedSpirit(player: Player, spiritId: string): boolean {
  const list = getOwnedSpirits(player);
  if (list.includes(spiritId)) return false;
  list.push(spiritId);
  player.setDynamicProperty(KEY_OWNED_SPIRITS, JSON.stringify(list));
  return true;
}

export function getSelectedSpirit(player: Player): string {
  const owned = getOwnedSpirits(player);
  const raw = player.getDynamicProperty(KEY_SELECTED_SPIRIT);
  if (typeof raw === "string" && owned.includes(raw)) return raw;
  return owned[0];
}

export function setSelectedSpirit(player: Player, spiritId: string): void {
  player.setDynamicProperty(KEY_SELECTED_SPIRIT, spiritId);
}

export function getSpiritLevel(player: Player): number {
  const raw = player.getDynamicProperty(KEY_SPIRIT_LEVEL);
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(5, Math.floor(raw)));
  }
  return 0;
}

export function setSpiritLevel(player: Player, level: number): void {
  player.setDynamicProperty(KEY_SPIRIT_LEVEL, Math.max(0, Math.min(5, Math.floor(level))));
}

export function getRoundtableReturnLocation(player: Player): ReturnLocationState | null {
  const parsed = parseJson<ReturnLocationState | null>(player.getDynamicProperty(KEY_ROUNDTABLE_RETURN), null);
  if (!parsed || typeof parsed.x !== "number") return null;
  return parsed;
}

export function setRoundtableReturnLocation(player: Player, loc: ReturnLocationState | null): void {
  player.setDynamicProperty(KEY_ROUNDTABLE_RETURN, loc ? JSON.stringify(loc) : "");
}

export function getNpcFlags(player: Player): Record<string, boolean> {
  const parsed = parseJson<Record<string, boolean>>(player.getDynamicProperty(KEY_NPC_FLAGS), {});
  return parsed && typeof parsed === "object" ? parsed : {};
}

export function setNpcFlag(player: Player, flag: string, value = true): void {
  const flags = getNpcFlags(player);
  flags[flag] = value;
  player.setDynamicProperty(KEY_NPC_FLAGS, JSON.stringify(flags));
}

export function isRoundtableBuilt(): boolean {
  return world.getDynamicProperty(KEY_ROUNDTABLE_BUILT) === true;
}

export function setRoundtableBuilt(value = true): void {
  world.setDynamicProperty(KEY_ROUNDTABLE_BUILT, value);
}
