/**
 * Everything NEON RAIN keeps between visits, in one versioned localStorage record.
 * Reads are validated field by field: a missing, partial or corrupt record falls back to defaults instead of
 * breaking the game, and the best score from the pre-1.0 key ('neon-rain-best') is migrated once.
 * Storage can be blocked (private mode, disabled cookies): every access is wrapped, the game then runs without saving.
 */
export type Difficulty = 'casual' | 'normal' | 'hardcore';
export const DIFFICULTY: Record<Difficulty, { label: string; hp: number; dmg: number; note: string }> = {
  casual: { label: 'CASUAL', hp: .6, dmg: .6, note: 'Enemies have 40% less health and hit 40% softer.' },
  normal: { label: 'NORMAL', hp: 1, dmg: 1, note: 'The intended balance.' },
  hardcore: { label: 'HARDCORE', hp: 1.35, dmg: 1.3, note: 'Tougher enemies that hit harder. For a full arsenal.' },
};

export interface Settings {
  master: number; music: number; sfx: number;
  shake: boolean; flashes: boolean; damageNumbers: boolean;
  difficulty: Difficulty;
}

/** A run snapshot taken at the start of a wave, so a death sends you back to that wave instead of wave 1. */
export interface Checkpoint {
  wave: number; kills: number; score: number; cash: number; hp: number;
  owned: boolean[]; selected: number; ammo: number[];
  missilesOwned: boolean[]; gunAmmo: number; payload: number;
  planeOwned: boolean; petsOwned: boolean[]; useAllOwned: boolean;
  difficulty: Difficulty; savedAt: number;
}

export interface Stats { runs: number; deaths: number; bestWave: number; kills: number; seconds: number; wins: number; }

export interface SaveData { version: 1; best: number; muted: boolean; settings: Settings; seen: string[]; checkpoint: Checkpoint | null; stats: Stats; }

const KEY = 'neon-rain:save', LEGACY_BEST = 'neon-rain-best';

export const defaultSettings = (reducedMotion = false): Settings => ({
  master: .8, music: .55, sfx: .9, shake: !reducedMotion, flashes: !reducedMotion, damageNumbers: true, difficulty: 'normal',
});
const defaultStats = (): Stats => ({ runs: 0, deaths: 0, bestWave: 0, kills: 0, seconds: 0, wins: 0 });

const num = (v: unknown, lo: number, hi: number, d: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const int = (v: unknown, lo: number, hi: number, d: number) => Math.round(num(v, lo, hi, d));
const bool = (v: unknown, d: boolean) => typeof v === 'boolean' ? v : d;
const bools = (v: unknown, n: number): boolean[] | null => Array.isArray(v) && v.length === n && v.every(x => typeof x === 'boolean') ? v as boolean[] : null;
const isDifficulty = (v: unknown): v is Difficulty => v === 'casual' || v === 'normal' || v === 'hardcore';

export interface Shape { weapons: number; missiles: number; pets: number; finalWave: number; }

/** Validates a checkpoint against the current game data; anything inconsistent rejects the whole checkpoint. */
export function validCheckpoint(v: unknown, s: Shape): Checkpoint | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  const owned = bools(c.owned, s.weapons), missilesOwned = bools(c.missilesOwned, s.missiles), petsOwned = bools(c.petsOwned, s.pets);
  if (!owned || !missilesOwned || !petsOwned || !owned[0]) return null;
  const wave = int(c.wave, 0, 9999, 0);
  if (wave < 2 || wave > s.finalWave) return null;
  const ammo = Array.isArray(c.ammo) && c.ammo.length === s.weapons && c.ammo.every(a => typeof a === 'number' && Number.isFinite(a)) ? (c.ammo as number[]).map(a => Math.min(150, Math.max(0, Math.round(a)))) : null;
  if (!ammo) return null;
  const selected = int(c.selected, 0, s.weapons - 1, 0), gunAmmo = int(c.gunAmmo, -1, s.missiles - 1, -1), payload = int(c.payload, -1, s.missiles - 1, -1);
  return {
    wave, kills: int(c.kills, 0, 1e9, 0), score: int(c.score, 0, 1e12, 0), cash: int(c.cash, 0, 1e12, 0), hp: num(c.hp, 1, 100, 100),
    owned, selected: owned[selected] ? selected : 0, ammo, missilesOwned,
    gunAmmo: gunAmmo >= 0 && missilesOwned[gunAmmo] ? gunAmmo : -1, payload: payload >= 0 && missilesOwned[payload] ? payload : -1,
    planeOwned: bool(c.planeOwned, false), petsOwned, useAllOwned: bool(c.useAllOwned, false),
    difficulty: isDifficulty(c.difficulty) ? c.difficulty : 'normal', savedAt: num(c.savedAt, 0, 1e15, 0),
  };
}

export function parseSave(raw: string | null, legacyBest: string | null, s: Shape, reducedMotion = false): SaveData {
  let o: Record<string, unknown> = {};
  if (raw) { try { const p = JSON.parse(raw); if (p && typeof p === 'object' && !Array.isArray(p)) o = p; } catch { /* corrupt: defaults */ } }
  const st = (o.settings && typeof o.settings === 'object' ? o.settings : {}) as Record<string, unknown>, d = defaultSettings(reducedMotion);
  const ss = (o.stats && typeof o.stats === 'object' ? o.stats : {}) as Record<string, unknown>, ds = defaultStats();
  const legacy = Number(legacyBest);
  return {
    version: 1,
    muted: bool(o.muted, false),
    best: Math.max(int(o.best, 0, 1e12, 0), Number.isFinite(legacy) && legacy > 0 ? Math.min(1e12, Math.round(legacy)) : 0),
    settings: {
      master: num(st.master, 0, 1, d.master), music: num(st.music, 0, 1, d.music), sfx: num(st.sfx, 0, 1, d.sfx),
      shake: bool(st.shake, d.shake), flashes: bool(st.flashes, d.flashes), damageNumbers: bool(st.damageNumbers, d.damageNumbers),
      difficulty: isDifficulty(st.difficulty) ? st.difficulty : d.difficulty,
    },
    seen: Array.isArray(o.seen) ? (o.seen as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 64) : [],
    checkpoint: validCheckpoint(o.checkpoint, s),
    stats: {
      runs: int(ss.runs, 0, 1e9, ds.runs), deaths: int(ss.deaths, 0, 1e9, ds.deaths), bestWave: int(ss.bestWave, 0, 9999, ds.bestWave),
      kills: int(ss.kills, 0, 1e12, ds.kills), seconds: num(ss.seconds, 0, 1e12, ds.seconds), wins: int(ss.wins, 0, 1e9, ds.wins),
    },
  };
}

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; }

/** The live save. `commit()` writes at most once per animation-free tick (debounced), `flush()` writes now. */
export class Store {
  data: SaveData; ok = true; private timer = 0;
  constructor(private shape: Shape, private kv: KV | null = safeLocalStorage(), reducedMotion = false) {
    let raw: string | null = null, legacy: string | null = null;
    try { raw = kv?.getItem(KEY) ?? null; legacy = kv?.getItem(LEGACY_BEST) ?? null; } catch { this.ok = false; }
    this.data = parseSave(raw, legacy, shape, reducedMotion);
    if (!kv) this.ok = false;
  }
  commit() { if (this.timer) return; this.timer = (globalThis.setTimeout as (f: () => void, ms: number) => number)(() => { this.timer = 0; this.flush(); }, 250); }
  flush() {
    if (!this.kv) return;
    try { this.kv.setItem(KEY, JSON.stringify(this.data)); this.kv.removeItem(LEGACY_BEST); this.ok = true; } catch { this.ok = false; }
  }
  seen(id: string) { return this.data.seen.includes(id); }
  markSeen(id: string) { if (!this.seen(id)) { this.data.seen.push(id); this.commit(); } }
  /** Fresh install: wipes progress and tutorial hints, keeps audio / accessibility settings. */
  resetProgress() { const { settings, muted } = this.data; this.data = parseSave(null, null, this.shape); this.data.settings = settings; this.data.muted = muted; this.flush(); }
}

function safeLocalStorage(): KV | null {
  try { const ls = globalThis.localStorage; const k = '__neon_probe__'; ls.setItem(k, '1'); ls.removeItem(k); return ls; } catch { return null; }
}
