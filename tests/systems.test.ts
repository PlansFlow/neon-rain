import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, WORLD, type Input } from '../src/game/simulation';
import { WEAPONS } from '../src/game/weapons';
import { MISSILES } from '../src/game/missiles';
import { PETS } from '../src/game/pets';
import { FINAL_WAVE, WAVE_QUOTA, hpMultiplier, ENEMIES } from '../src/game/enemies';
import { DIFFICULTY, Store, parseSave, validCheckpoint, type KV } from '../src/game/storage';

const shape = { weapons: WEAPONS.length, missiles: MISSILES.length, pets: PETS.length, finalWave: FINAL_WAVE };
const idle: Input = { move: 0, jump: false, dash: false, shoot: false, aimX: 1100, aimY: 601 };
const memory = (init: Record<string, string> = {}): KV & { m: Record<string, string> } => {
  const m = { ...init };
  return { m, getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } };
};
const killsBefore = (wave: number) => WAVE_QUOTA.slice(0, wave - 1).reduce((a, b) => a + b, 0);

test('save: missing, corrupt or wrong-typed data falls back to defaults without throwing', () => {
  for (const raw of [null, '', '{', 'null', '[]', '42', '{"settings":"x","stats":[1],"seen":{},"best":"lots"}', '{"settings":{"master":9,"music":-3,"sfx":NaN}}']) {
    const d = parseSave(raw, null, shape);
    assert.equal(d.version, 1); assert.equal(d.best, 0); assert.equal(d.checkpoint, null);
    assert.ok(d.settings.master >= 0 && d.settings.master <= 1 && d.settings.music >= 0 && d.settings.music <= 1);
    assert.equal(d.settings.difficulty, 'normal'); assert.deepEqual(d.seen, []);
  }
  const clamped = parseSave('{"settings":{"master":9,"music":-3,"difficulty":"impossible","shake":"yes"}}', null, shape);
  assert.equal(clamped.settings.master, 1); assert.equal(clamped.settings.music, 0); assert.equal(clamped.settings.difficulty, 'normal'); assert.equal(typeof clamped.settings.shake, 'boolean');
});

test('save: the pre-1.0 best score is migrated and the old key retired only after a successful write', () => {
  const kv = memory({ 'neon-rain-best': '3629460' });
  const store = new Store(shape, kv);
  assert.equal(store.data.best, 3629460);
  assert.ok('neon-rain-best' in kv.m, 'legacy key kept until the new record is written');
  store.flush();
  assert.ok(!('neon-rain-best' in kv.m)); assert.equal(JSON.parse(kv.m['neon-rain:save']).best, 3629460);
  // reload from the new record
  assert.equal(new Store(shape, kv).data.best, 3629460);
});

test('save: blocked storage never throws and the game still runs', () => {
  const broken: KV = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('denied'); } };
  const store = new Store(shape, broken);
  assert.equal(store.ok, false); assert.doesNotThrow(() => store.flush()); assert.equal(store.data.best, 0);
  const none = new Store(shape, null); assert.doesNotThrow(() => { none.markSeen('x'); none.flush(); });
});

test('checkpoint: a snapshot survives JSON and restores the run at the start of that wave', () => {
  const s = new Simulation(() => .5); s.start(); s.enemies = [];
  s.cash = 1e9; s.buy(5); s.buy(9); s.buyPet(0); s.buyPet(2); s.buyPlane(); s.buyMissile(0); s.cash = 4321;
  s.kills = killsBefore(12) + 3; s.score = 77777; s.player.hp = 64;
  let saved: unknown = null; s.onWaveStart = snap => { saved = JSON.parse(JSON.stringify(snap)); };
  s.tick(1 / 120, idle);
  assert.equal(s.wave, 12); assert.ok(saved, 'wave start produced a checkpoint');
  const cp = validCheckpoint({ ...(saved as object), difficulty: 'normal', savedAt: 1 }, shape);
  assert.ok(cp, 'checkpoint validates');

  const r = new Simulation(() => .5); r.restore(cp!);
  assert.equal(r.mode, 'playing'); assert.equal(r.wave, 12); assert.equal(r.kills, cp!.kills); assert.equal(r.cash, cp!.cash);
  assert.deepEqual(r.owned, s.owned); assert.equal(r.primary, s.primary); assert.equal(r.pets.length, 2); assert.equal(r.planeOwned, true);
  assert.equal(r.player.hp, 64); assert.equal(r.enemies.length, 0); assert.ok(r.lull > 0, 'restored into the breather before the wave');
  // the breather passes and the wave plays normally (no double wave bonus, no wave skip)
  const cash = r.cash; for (let i = 0; i < 120 * 8; i++) r.tick(1 / 120, idle);
  assert.equal(r.wave, 12); assert.ok(r.enemies.length > 0, 'enemies arrive after the breather'); assert.ok(r.cash >= cash);
});

test('checkpoint: low HP is topped up to 50, invalid checkpoints are rejected, the final wave resumes the finale', () => {
  const base = { wave: 20, kills: killsBefore(20), score: 1, cash: 1, hp: 3, owned: WEAPONS.map((_, i) => i === 0), selected: 0, ammo: WEAPONS.map(() => 90), missilesOwned: MISSILES.map(() => false), gunAmmo: -1, payload: -1, planeOwned: false, petsOwned: PETS.map(() => false), useAllOwned: false, difficulty: 'normal', savedAt: 0 };
  const r = new Simulation(() => .5); r.restore(validCheckpoint(base, shape)!); assert.equal(r.player.hp, 50);
  assert.equal(validCheckpoint({ ...base, wave: 1 }, shape), null);
  assert.equal(validCheckpoint({ ...base, wave: FINAL_WAVE + 1 }, shape), null);
  assert.equal(validCheckpoint({ ...base, owned: [true] }, shape), null, 'weapon list from another version');
  assert.equal(validCheckpoint({ ...base, owned: base.owned.map(() => false) }, shape), null, 'starter weapon must be owned');
  assert.equal(validCheckpoint({ ...base, ammo: 'x' }, shape), null);
  assert.equal(validCheckpoint({ ...base, gunAmmo: 3 }, shape)!.gunAmmo, -1, 'a missile that is not owned cannot be equipped');
  const f = new Simulation(() => .5); f.restore(validCheckpoint({ ...base, wave: FINAL_WAVE, kills: killsBefore(FINAL_WAVE) }, shape)!);
  assert.equal(f.finale, true); assert.ok(f.enemies.some(e => e.kind === 'applicant'));
});

test('difficulty scales enemy health and damage taken, and survives restarts', () => {
  const s = new Simulation(() => .5); s.difficulty = { hp: DIFFICULTY.casual.hp, dmg: DIFFICULTY.casual.dmg }; s.start();
  const e = s.spawnEnemy(1200, 'heavy');
  assert.equal(e.maxHp, Math.round(ENEMIES.heavy.hp * hpMultiplier(1) * DIFFICULTY.casual.hp));
  s.hurtPlayer(20); assert.equal(s.player.hp, 100 - 20 * DIFFICULTY.casual.dmg);
  s.restart(); assert.deepEqual(s.difficulty, { hp: DIFFICULTY.casual.hp, dmg: DIFFICULTY.casual.dmg });
  s.god = true; s.player.invulnerable = 0; s.hurtPlayer(50); assert.equal(s.player.hp, 100);
  s.reset(); assert.equal(s.mode, 'ready'); assert.equal(s.god, true);
});

test('jump buffer: pressing jump just before landing still jumps', () => {
  const s = new Simulation(() => .5); s.start(); s.enemies = []; (s as unknown as { spawnTime: number }).spawnTime = 1e9;
  s.tick(1 / 120, { ...idle, jump: true });
  let t = 0; while (s.player.y < WORLD.ground - 1 && t < 600) { s.tick(1 / 120, idle); t++; if (s.player.vy > 0 && WORLD.ground - s.player.y < 25) break; }
  // press while still airborne, about to land
  s.tick(1 / 120, { ...idle, jump: true });
  for (let i = 0; i < 30; i++) s.tick(1 / 120, idle);
  assert.ok(s.player.y < WORLD.ground - 20, 'the buffered press produced a second jump');
});

test('regression: re-pressing or swapping weapons never resets a cooldown (no fire-rate exploit)', () => {
  const s = new Simulation(() => .5); s.start(); s.enemies = []; (s as unknown as { spawnTime: number }).spawnTime = 1e9;
  s.cash = 1e9; s.buy(1); s.buy(2);
  const shoot = { ...idle, shoot: true };
  const volleys = (mash: (t: number) => void) => { let n = 0; for (let t = 0; t < 240; t++) { mash(t); s.tick(1 / 120, shoot); n += s.events.filter(e => e.type === 'shot').length; } return n; };
  s.select(1); for (let i = 0; i < 400; i++) s.tick(1 / 120, idle);
  const honest = volleys(() => {});
  s.select(2); for (let i = 0; i < 400; i++) s.tick(1 / 120, idle);
  const honest2 = volleys(() => {});
  s.select(1); for (let i = 0; i < 400; i++) s.tick(1 / 120, idle);
  const mashed = volleys(t => { if (t % 12 === 0) s.select(1); });
  for (let i = 0; i < 400; i++) s.tick(1 / 120, idle);
  const swapped = volleys(t => { if (t % 12 === 0) s.select(t % 24 === 0 ? 2 : 1); });
  assert.ok(mashed <= honest + 1, `mashing the key: ${mashed} vs ${honest}`);
  assert.ok(swapped <= honest + honest2 + 2, `swapping can't beat both guns' own rates: ${swapped} vs ${honest}+${honest2}`);
});

test('regression: KEEP FIGHTING goes straight to wave 51 with a breather', () => {
  const s = new Simulation(() => .5); s.start();
  s.kills = killsBefore(FINAL_WAVE) + 1; s.wave = FINAL_WAVE; s.mode = 'won';
  s.enterEndless();
  assert.equal(s.wave, FINAL_WAVE + 1); assert.equal(s.waveProgress.wave, FINAL_WAVE + 1); assert.equal(s.waveProgress.into, 0);
  assert.equal(s.mode, 'playing'); assert.ok(s.lull > 0); assert.equal(s.endless, true);
});

test('regression: HP stays a whole number on every difficulty, beam weapons cannot buy ammo', () => {
  const s = new Simulation(() => .5); s.difficulty = { hp: 1, dmg: DIFFICULTY.hardcore.dmg }; s.start();
  for (let i = 0; i < 5; i++) { s.player.invulnerable = 0; s.hurtPlayer(7); assert.ok(Number.isInteger(s.player.hp)); }
  const beam = WEAPONS.findIndex(w => w.shape === 'beam'); s.cash = 1e9; s.buy(beam);
  const cash = s.cash; assert.equal(s.buyAmmo(), false); assert.equal(s.cash, cash);
});
