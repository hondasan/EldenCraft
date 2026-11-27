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
