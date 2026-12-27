import Phaser from 'phaser';
import { ABILITY, STREAK, USE_ALL, Simulation } from './game/simulation';
import { asset } from './game/assets';
import { BONUS_FROM, WEAPONS, shortMoney } from './game/weapons';
import { MISSILES, PLANE } from './game/missiles';
import { ShopUI } from './ui/shop';
import { ENEMIES, FINAL_WAVE } from './game/enemies';
import { Sound } from './game/audio';
import { PETS } from './game/pets';
import { DIFFICULTY, Store, type Difficulty, type Settings } from './game/storage';
import { installQA } from './ui/qa';
import { StreetScene } from './phaser/StreetScene';
import './ui/style.css';

const sim = new Simulation(), audio = new Sound(), scene = new StreetScene(sim, audio);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = new Store({ weapons: WEAPONS.length, missiles: MISSILES.length, pets: PETS.length, finalWave: FINAL_WAVE }, undefined, reducedMotion);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

// 35 compact tiles. Locked guns stay a mystery until the score reaches them.
$('weapons').innerHTML = WEAPONS.map((w, i) =>
  `<button class="gun locked${i >= BONUS_FROM ? ' legend' : ''}" data-weapon="${i}" style="--c:${hex(w.color)}"><i class="sw"></i><span class="gn">${String(i + 1).padStart(2, '0')}</span><span class="nm"></span></button>`).join('');
const tiles = [...document.querySelectorAll<HTMLButtonElement>('.gun')];

let best = store.data.best, bestAtRunStart = best;
let lastMode = '', lastSig = '';
const format = (n: number) => String(n).padStart(6, '0');

function renderTiles() {
  tiles.forEach((tile, i) => {
    const w = WEAPONS[i], open = sim.owned[i], on = open && sim.active[i];
    tile.classList.toggle('locked', !open); tile.classList.toggle('on', on); tile.classList.toggle('off', open && !on);
    tile.title = open ? `${w.name} — ${w.tag} (${on ? 'equipped' : 'click to equip'})` : `${w.name}: ${shortMoney(w.price)} in the shop`;
    tile.setAttribute('aria-pressed', String(on)); tile.setAttribute('aria-label', open ? `${i + 1}: ${w.name}, ${on ? 'equipped' : 'owned'}` : `${i + 1}: ${w.name}, not installed, ${w.price} dollars`);
  });
}

function hud() {
  $('score').textContent = format(sim.score);
  if (sim.score > best && !qa) { best = store.data.best = sim.score; store.commit(); }
  $('best').textContent = 'BEST ' + format(best);

  const wp = sim.waveProgress, endless = sim.wave > FINAL_WAVE;
  $('wave').textContent = sim.wave === FINAL_WAVE ? 'FINAL WAVE' : 'WAVE ' + String(sim.wave).padStart(2, '0') + (endless ? ' · ENDLESS' : '');
  $('wave-fill').style.width = Math.min(100, wp.into / wp.quota * 100) + '%';
  $('wave-kills').textContent = `${wp.into}/${wp.quota}`;
  $('health-fill').style.width = sim.player.hp + '%'; $('health-label').textContent = sim.player.hp + ' HP';
  // compact combat HUD: wave, alive, kills, HP
  const boss = sim.boss, wp2 = sim.waveProgress;
  $('hw-num').textContent = String(Math.min(sim.wave, 99)).padStart(2, '0');
  $('hud-wave').classList.toggle('final', sim.wave >= FINAL_WAVE && !sim.endless);
  $('hw-fill').style.width = (boss ? boss.hp / boss.maxHp * 100 : Math.min(100, wp2.into / wp2.quota * 100)) + '%';
  $('hw-alive').textContent = String(sim.enemies.length);
  $('hw-kills').textContent = sim.kills.toLocaleString();
  const lull = $('hw-next'); lull.textContent = sim.lull > 0 && sim.mode === 'playing' ? `NEXT WAVE ${Math.ceil(sim.lull)}` : ''; lull.classList.toggle('on', sim.lull > 0);
  const hp = Math.max(0, Math.ceil(sim.player.hp));
  $('jet-fill').style.width = Math.round(sim.jetFuel * 100) + '%'; const jr = $('jet-row'); jr.classList.toggle('on', sim.jetOn); jr.classList.toggle('full', sim.jetFuel >= 1 && !sim.jetOn); jr.classList.toggle('empty', sim.jetFuel <= .02);
  $('hp-now').textContent = String(hp); $('hp-fill').style.width = hp + '%'; $('hp-trail').style.width = hp + '%';
  $('hud-hp').classList.toggle('low', hp <= 30 && hp > 15); $('hud-hp').classList.toggle('critical', hp <= 15);
  $('hp-dash').textContent = sim.player.dashCooldown > 0 ? 'DASH ' + sim.player.dashCooldown.toFixed(1) + 's' : 'DASH READY';
  $('hp-dash').classList.toggle('ready', sim.player.dashCooldown <= 0);
  $('dash-label').textContent = sim.player.dashCooldown > 0 ? 'DASH ' + sim.player.dashCooldown.toFixed(1) + 's' : 'DASH READY';
  const bosses = sim.enemies.filter(e => e.kind === 'titan' || e.kind === 'alien' || e.kind === 'truck' || e.kind === 'applicant');
  $('boss').classList.toggle('hidden', bosses.length === 0);
  $('boss').classList.toggle('final', bosses.some(e => e.kind === 'applicant'));
  if (bosses.length) {
    const final = bosses.find(e => e.kind === 'applicant');
    const top = final ? 'applicant' : bosses.some(e => e.kind === 'truck') ? 'truck' : bosses.some(e => e.kind === 'alien') ? 'alien' : 'titan';
    $('boss-name').textContent = final ? `${ENEMIES.applicant.label}  ·  PHASE ${sim.bossPhase(final)} / 3` : ENEMIES[top].label + (bosses.length > 1 ? ' ×' + bosses.length : '');
    const tracked = final ? [final] : bosses;
    $('boss-fill').style.width = tracked.reduce((a, e) => a + e.hp, 0) / tracked.reduce((a, e) => a + e.maxHp, 0) * 100 + '%';
  }
  // ability bar: grenade, missile, jet. Locked ones say where to unlock them.
  const ab = (id: string, state: string, fill: number, cls: 'ready' | 'cool' | 'locked') => {
    const el = $(id); el.classList.toggle('ready', cls === 'ready'); el.classList.toggle('cool', cls === 'cool'); el.classList.toggle('locked', cls === 'locked');
    $(id === 'air' ? 'air-state' : id + '-state').textContent = state; $(id === 'air' ? 'air-fill' : id + '-fill').style.width = Math.max(0, Math.min(100, fill)) + '%';
  };
  ab('ab-grenade', `${sim.grenades}/${ABILITY.grenadeMax}`, sim.grenades >= ABILITY.grenadeMax ? 100 : sim.grenadeRegen / ABILITY.grenadeRegen * 100, sim.grenades > 0 ? 'ready' : 'cool');
  if (sim.gunAmmo < 0) ab('ab-missile', 'BUY IN ORDNANCE', 0, 'locked');
  else ab('ab-missile', sim.missileCd > 0 ? Math.ceil(sim.missileCd) + 's' : MISSILES[sim.gunAmmo].name, (1 - sim.missileCd / ABILITY.missileCd) * 100, sim.missileReady ? 'ready' : 'cool');
  if (!sim.planeOwned) ab('air', `ARMORY ${shortMoney(PLANE.price)}`, 0, 'locked');
  else ab('air', sim.plane ? 'INBOUND' : sim.planeCd > 0 ? Math.ceil(sim.planeCd) + 's' : 'READY', sim.plane ? 100 : (1 - sim.planeCd / PLANE.cooldown) * 100, sim.planeReady ? 'ready' : 'cool');
  $('ab-useall').classList.toggle('hidden', !sim.allWeaponsOwned && !sim.useAllOwned);
  if (!sim.useAllOwned) ab('ab-useall', `ARMORY ${shortMoney(USE_ALL.price)}`, 0, 'locked');
  else ab('ab-useall', sim.useAll > 0 ? 'FIRING ' + Math.ceil(sim.useAll) + 's' : sim.useAllCd > 0 ? Math.ceil(sim.useAllCd) + 's' : 'READY', sim.useAll > 0 ? sim.useAll / USE_ALL.duration * 100 : (1 - sim.useAllCd / USE_ALL.cooldown) * 100, sim.useAllReady || sim.useAll > 0 ? 'ready' : 'cool');
  $('streak').textContent = sim.overdrive > 0 ? `OVERDRIVE ${Math.ceil(sim.overdrive)}s` : sim.streak >= 10 ? `STREAK ${sim.streak} · ${Math.max(0, STREAK.overdriveAt - sim.streak) || 'MAX'}${sim.streak < STREAK.overdriveAt ? ' TO OVERDRIVE' : ''}` : '';
  $('streak').classList.toggle('od', sim.overdrive > 0);
  $('danger').classList.toggle('on', sim.mode === 'playing' && sim.player.hp <= 30);
  $('combo').textContent = sim.combo > 1 ? `${sim.combo} CHAIN / ×${sim.multiplier}` : '';

  $('cash').textContent = '$' + sim.cash.toLocaleString();
  const w=WEAPONS[sim.primary],heat=sim.heat[sim.primary],ammo=sim.ammo[sim.primary];
  $('ammo-number').textContent=sim.energyWeapon?(sim.overheated[sim.primary]?'COOLING':Math.round(heat)+'%'):String(ammo).padStart(3,'0');
  $('ammo-kind').textContent=sim.energyWeapon?'HEAT / AUTO COOL':'ROUNDS / 150';
  $('ammo-bar').style.width=(sim.energyWeapon?heat:ammo/150*100)+'%';
  $('ammo-readout').classList.toggle('low',sim.energyWeapon?sim.overheated[sim.primary]:ammo<15);
  $('equipped-name').textContent=w.name;
  $('objective').textContent=sim.finale?'DEFEAT THE APPLICATION':'ELIMINATE '+Math.max(0,wp.quota-wp.into)+' HOSTILES TO ADVANCE';
  const sig = sim.owned.map(Number).join('') + ':' + sim.active.map(Number).join('');
  if (sig !== lastSig) {
    lastSig = sig; renderTiles();
    $('arsenal-count').textContent = `${String(sim.ownedCount).padStart(2, '0')} / ${WEAPONS.length}`;
    $('stack').textContent = `EQUIPPED · ${WEAPONS[sim.primary].name}`; $('stack').classList.toggle('hot', sim.activeCount >= 10);
  }
  const nextIdx = sim.nextMod, next = nextIdx === null ? null : WEAPONS[nextIdx];
  if (next) {
    $('next-label').textContent = `NEXT WEAPON: ${next.name} ${shortMoney(next.price)}`;
    $('next-fill').style.width = Math.min(100, sim.cash / next.price * 100) + '%';
    $('shop-btn').classList.toggle('afford', sim.cash >= next.price);
  } else { $('next-label').textContent = 'ARSENAL COMPLETE'; $('next-fill').style.width = '100%'; $('shop-btn').classList.remove('afford'); }

  audio.setPaused(sim.mode === 'paused' || shopOpen || settingsOpen);
  audio.setIntensity(sim.mode !== 'playing' ? .12 : bosses.length ? 1 : sim.lull > 0 ? .3 : Math.min(.85, .5 + sim.enemies.length / 150));
  if (sim.mode === 'playing') onboarding();
  if (lastMode !== sim.mode) {
    const prev = lastMode;
    lastMode = sim.mode; $('stage').className = sim.mode;
    if (sim.mode === 'over' && prev && prev !== 'over') endRun(false);
    if (sim.mode === 'won' && prev && prev !== 'won') endRun(true);
    if (sim.mode === 'ready') renderHome();
    $('to-menu').classList.toggle('hidden', sim.mode !== 'paused' && sim.mode !== 'over');
    $('run-stats').classList.toggle('hidden', sim.mode !== 'over');
    $('retry-wave').classList.toggle('hidden', !(sim.mode === 'over' && store.data.checkpoint));
    $('overlay').classList.toggle('hidden', sim.mode === 'playing' || sim.mode === 'won' || shopOpen);
    $('pause').textContent = sim.mode === 'paused' ? '▶' : 'Ⅱ'; $('pause').setAttribute('aria-label', sim.mode === 'paused' ? 'Resume game' : 'Pause game');
    if (sim.mode === 'paused') {
      $('overline').textContent = 'TAKE A BREATHER'; $('headline').innerHTML = 'RAIN<br/><em>CHECK.</em>'; $('message').textContent = 'Your street will be right here.';
      $('start').innerHTML = 'BACK TO IT <span>↵</span>'; $('intro-hint').textContent = 'ESC TO RESUME';
    } else if (sim.mode === 'over') {
      $('overline').textContent = 'ONE MORE RUN?'; $('headline').innerHTML = 'NICE<br/><em>RUN.</em>';
      const newBest = sim.score > bestAtRunStart && sim.score > 0;
      $('overline').textContent = newBest ? 'NEW PERSONAL BEST' : 'ONE MORE RUN?';
      $('message').textContent = newBest ? `${format(sim.score)} POINTS. THE STREET REMEMBERS.` : `BEST ${format(best)} · ${format(Math.max(0, best - sim.score))} TO BEAT IT`;
      const cp = store.data.checkpoint; if (cp) $('retry-wave').querySelector('b')!.textContent = String(cp.wave).padStart(2, '0');
      $('run-stats').innerHTML = runStats();
      $('start').innerHTML = 'NEW RUN <span>↵</span>'; $('intro-hint').textContent = store.data.checkpoint ? 'RETRY WAVE KEEPS YOUR WEAPONS, CASH AND SCORE FROM THE START OF THAT WAVE.' : 'ONE WEAPON. YOUR COMPANIONS. ONE MORE RUN.';
    }
    if (sim.mode === 'won') showEnding(); else $('ending').classList.add('hidden');
  }
}

let toastTimer = 0;
function toast(title: string, sub = '', kind = 'wave') {
  const el = $('toast');
  el.className = ''; void el.offsetWidth;
  el.innerHTML = `<b>${title}</b><span>${sub}</span>`; el.className = 'show ' + kind;
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { el.className = ''; }, 2200);
}
scene.onToast = toast;


// ── The Rainmaker shop (see ui/shop.ts) ───────────────────────────────
let shopOpen = false, resumeAfterShop = false;
const shop = $('shop');
const shopUI = new ShopUI(shop, sim, audio, { close: () => closeShop(), change: () => { lastSig = ''; hud(); } });

function openShop() {
  if (shopOpen || (sim.mode !== 'playing' && sim.mode !== 'paused')) return;
  resumeAfterShop = sim.mode === 'playing'; sim.mode = 'paused'; shopOpen = true;
  shop.classList.remove('hidden'); shopUI.render();(shop.querySelector('[data-act=close]') as HTMLElement)?.focus(); shopUI.startAnimation(); hud();
}
function closeShop(resume = true) {
  if (!shopOpen) return;
  shopOpen = false; shop.classList.add('hidden'); shopUI.stopAnimation();
  // back in combat, nothing keeps focus (a focused button would turn the next Enter / Space into a click)
  if (resume && resumeAfterShop) (document.activeElement as HTMLElement | null)?.blur?.(); else $('shop-btn').focus();
  if (resume && resumeAfterShop) sim.mode = 'playing';
  lastMode = ''; hud();
}
function toggleShop() { if (shopOpen) closeShop(); else openShop(); }

// ── Abilities: keys (any layout) and the clickable ability buttons share one path with clear feedback ──
type Ability = 'plane' | 'grenade' | 'missile' | 'useAll';
const ABILITY_NAME: Record<Ability, string> = { plane: 'AIRSTRIKE', grenade: 'GRENADE', missile: 'MISSILE', useAll: 'USE ALL' };
let hintAt = 0;
function hint(title: string, sub: string) { const t = performance.now(); if (t - hintAt < 900) return; hintAt = t; toast(title, sub, 'unlock'); }
/** Explains why an ability can't fire right now; returns true when it can. */
function abilityCheck(kind: Ability, fromClick: boolean): boolean {
  if (sim.mode !== 'playing') return false;
  const locked = kind === 'plane' ? !sim.planeOwned : kind === 'missile' ? sim.gunAmmo < 0 : kind === 'useAll' ? !sim.useAllOwned : false;
  if (locked) {
    const where = kind === 'plane' ? 'AIRSTRIKE' : kind === 'missile' ? 'ORDNANCE' : 'ARMORY';
    const price = kind === 'plane' ? ' · ' + shortMoney(PLANE.price) : kind === 'useAll' ? ' · ' + shortMoney(USE_ALL.price) : '';
    if (fromClick) { shopUI.tab = kind === 'plane' ? 'air' : kind === 'missile' ? 'ammo' : 'armory'; openShop(); }
    else hint(`${ABILITY_NAME[kind]} LOCKED`, `BUY IT IN THE ARMORY → ${where} TAB${price}   ·   RIGHT-CLICK / E`);
    return false;
  }
  const wait = kind === 'plane' ? (sim.plane ? -1 : sim.planeCd) : kind === 'missile' ? sim.missileCd : kind === 'useAll' ? (sim.useAll > 0 ? -1 : sim.useAllCd) : (sim.grenades > 0 ? 0 : ABILITY.grenadeRegen - sim.grenadeRegen);
  if (wait !== 0) { hint(`${ABILITY_NAME[kind]} ${wait < 0 ? 'ALREADY ACTIVE' : 'RECHARGING'}`, wait < 0 ? '' : `READY IN ${Math.ceil(wait)}s`); return false; }
  return true;
}
document.querySelectorAll<HTMLButtonElement>('[data-ability]').forEach(b => {
  b.addEventListener('pointerdown', e => e.preventDefault()); // keep focus (and Space = jump) on the game
  b.addEventListener('click', () => { const k = b.dataset.ability as Ability; audio.unlock(); if (abilityCheck(k, true)) scene.trigger(k); b.blur(); });
});
// Right click anywhere on the stage opens the Armory straight away (and closes it again); no browser menu.
$('stage').addEventListener('contextmenu', e => { e.preventDefault(); toggleShop(); });

// ── Wave 50 finale: the plot twist ───────────────────────────────────
const ENDING: { k: string; t: string; p: string; img?: string; stamp?: boolean }[] = [
  { k: 'WAVE 50 · CLEARED', t: 'THE LAST PAGE FALLS.', p: 'It drifts down through the rain and lands at your feet, face up. It is not a weapon. It never was. It is a form, filled in by hand.' },
  { k: 'POSITION APPLIED FOR', t: '“SOMEONE ON YOUR SIDE.”', p: 'Experience: fifty waves of trying to reach you. Every runner, every drone, every rumbling truck, every carrier in the clouds was carrying a copy. The whole city was a queue, and you kept turning it away.' },
  { k: 'REFERENCES', t: 'THE RAIN.', p: 'Under “why do you want this job” there is one line: “Nobody should hold the street alone.” The rain over East District thins, then stops. Somewhere behind the towers, the sun is coming up.', img: 'applicant-4' },
  { k: 'YOUR DECISION', t: 'HIRED.', p: 'You sign it. The page uncurls, blinks, and smiles. For the first time since wave one, the hero of NEON RAIN has a colleague.', img: 'applicant-1', stamp: true },
];
let endingStep = 0;
function showEnding() { endingStep = 0; renderEnding(); $('ending').classList.remove('hidden'); }
function renderEnding() {
  const el = $('ending');
  if (endingStep < ENDING.length) {
    const s = ENDING[endingStep];
    el.innerHTML = `<div class="end-card">${s.img ? `<div class="end-art"><img src="${asset('final/' + s.img + '.png')}" alt=""/>${s.stamp ? '<span class="end-stamp">HIRED</span>' : ''}</div>` : ''}<span class="eyebrow">${s.k}</span><h2>${s.t}</h2><p>${s.p}</p><button class="primary" data-end="next">CONTINUE <span>↵</span></button></div>`;
  } else {
    el.innerHTML = `<div class="end-card"><span class="eyebrow">THE END</span><h2>NEON RAIN</h2><p>${format(sim.score)} POINTS · ${sim.kills.toLocaleString()} ELIMINATED · ${sim.ownedCount}/${WEAPONS.length} WEAPONS</p><p class="end-note">Your new colleague is waiting by the curb.</p><div class="end-actions"><button class="primary" data-end="endless">KEEP FIGHTING, TOGETHER <span>ENDLESS</span></button><button class="secondary" data-end="new">NEW RUN</button></div></div>`;
  }
  el.querySelector<HTMLButtonElement>('button')?.focus();
}

function beginRun() { scene.resetFx(); bestAtRunStart = best; runStart = performance.now(); store.data.stats.runs++; store.commit(); }
function start() {
  audio.unlock();
  if (!loaded) return;
  if (sim.mode === 'ready') { sim.start(); beginRun(); hintShown = 0; window.setTimeout(() => toast('HOLD SPACE · JETPACK   ·   G · GRENADE', 'F · MISSILE   ·   Q · AIRSTRIKE   ·   E / RIGHT-CLICK · ARMORY', 'unlock'), 1200); } else if (sim.mode === 'over') { closeShop(false); sim.restart(); beginRun(); lastSig = ''; } else if (sim.mode === 'paused') sim.mode = 'playing';
  else if (sim.mode === 'won') { if (endingStep < ENDING.length) { endingStep++; renderEnding(); return; } }
  $('start').blur(); hud();
}
function pause() { audio.unlock(); if (sim.mode === 'playing') sim.mode = 'paused'; else if (sim.mode === 'paused') sim.mode = 'playing'; hud(); }

$('start').addEventListener('click', start);
$('play').addEventListener('click', () => { start(); $('play').blur(); });
$('ending').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-end]'); if (!b) return;
  if (b.dataset.end === 'next') { endingStep++; renderEnding(); }
  else if (b.dataset.end === 'endless') { audio.setMood('dawn'); sim.enterEndless(); lastSig = ''; hud(); toast('ENDLESS', 'YOUR NEW COLLEAGUE FIGHTS AT YOUR SIDE', 'legend'); }
  else { closeShop(false); audio.setMood('night'); sim.restart(); beginRun(); lastSig = ''; hud(); }
});
$('shop-btn').addEventListener('click', () => { toggleShop(); $('shop-btn').blur(); });
$('pause').addEventListener('click', () => { pause(); $('pause').blur(); });
// Full screen: the whole app (stage + shop + overlays) goes full screen; hidden where the browser can't do it (iPhone Safari).
const fsDoc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void>; webkitFullscreenEnabled?: boolean };
const fsRoot = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
const fsOn = () => !!(document.fullscreenElement || fsDoc.webkitFullscreenElement);
async function toggleFullscreen() {
  try {
    if (fsOn()) await (document.exitFullscreen ? document.exitFullscreen() : fsDoc.webkitExitFullscreen?.());
    else {
      await (fsRoot.requestFullscreen ? fsRoot.requestFullscreen({ navigationUI: 'hide' }) : fsRoot.webkitRequestFullscreen?.());
      try { await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'); } catch { /* desktop / unsupported */ }
    }
  } catch { toast('FULL SCREEN BLOCKED BY BROWSER'); }
}
function syncFullscreen() {
  const on = fsOn();
  for (const id of ['fullscreen', 'home-fullscreen']) { const b = $(id); b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Exit full screen' : 'Enter full screen'); b.title = on ? 'Exit full screen (V)' : 'Full screen (V)'; }
  const label = $('home-fullscreen').querySelector('span'); if (label) label.textContent = on ? 'EXIT FULL SCREEN' : 'FULL SCREEN';
}
if (!(document.fullscreenEnabled || fsDoc.webkitFullscreenEnabled)) for (const id of ['fullscreen', 'home-fullscreen']) $(id).hidden = true;
for (const id of ['fullscreen', 'home-fullscreen']) $(id).addEventListener('click', () => { void toggleFullscreen(); $(id).blur(); });
document.addEventListener('fullscreenchange', syncFullscreen); document.addEventListener('webkitfullscreenchange', syncFullscreen);
function syncSoundButton() { $('sound').textContent = audio.enabled ? 'SOUND ON' : 'SOUND OFF'; $('sound').setAttribute('aria-label', audio.enabled ? 'Mute sound' : 'Enable sound'); }
$('sound').addEventListener('click', () => {
  audio.unlock(); audio.setEnabled(!audio.enabled); store.data.muted = !audio.enabled; store.commit(); syncSoundButton(); $('sound').blur();
});
$('weapons').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-weapon]');
  if (!b) return;
  const i = Number(b.dataset.weapon); b.blur();
  if (sim.owned[i]) { sim.select(i); lastSig = ''; hud(); } else openShop();
});
window.addEventListener('keydown', e => {
  if(e.repeat)return;
  if (settingsOpen) { if (e.key === 'Escape' || e.code === 'KeyO') { e.preventDefault(); closeSettings(); } else if (e.key === 'Tab') trapFocus(e, $('settings')); return; }
  if (e.code === 'KeyO' && !shopOpen) { openSettings(); return; }
  if(shopOpen&&e.key==='Tab'){const els=[...shop.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]')];const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;}
  if(shopOpen&&!['KeyE','KeyB','Escape'].includes(e.code)&&e.key!=='Escape')return;
  // the scene reads held keys itself; here we only explain locked / recharging abilities
  const abilityKey = ({ KeyQ: 'plane', KeyF: 'missile', KeyX: 'useAll', KeyG: 'grenade' } as Record<string, Ability>)[e.code];
  if (abilityKey && !shopOpen) abilityCheck(abilityKey, false);
  if (/^Digit[0-9]$/.test(e.code)) { const d = e.code.slice(5); sim.select(d === '0' ? 9 : Number(d) - 1); lastSig = ''; hud(); }
  if (e.code === 'KeyE') { e.preventDefault();toggleShop(); }
  if (e.code === 'KeyB') toggleShop();
  if (e.key === 'Escape') { if (shopOpen) closeShop(); else pause(); }
  if (e.key === 'Enter' && sim.mode !== 'playing' && !shopOpen && !(document.activeElement instanceof HTMLButtonElement && document.activeElement !== $('start'))) { e.preventDefault(); start(); }
  if (e.code === 'KeyM') $('sound').click();
  if (e.code === 'KeyV') void toggleFullscreen();
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
  const control = button.dataset.control as keyof typeof scene.touch;
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); scene.touch[control] = true; audio.unlock(); });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, () => { scene.touch[control] = false; });
}
document.addEventListener('visibilitychange', () => { if (document.hidden && sim.mode === 'playing' && !shopOpen) { sim.mode = 'paused'; hud(); } });

$('stage').appendChild($('ammo-readout'));

// ── Run bookkeeping: checkpoints at every wave start, stats when a run ends ──
let runStart = 0, loaded = false, qa = false;
sim.onWaveStart = snap => {
  store.data.checkpoint = { ...snap, difficulty: store.data.settings.difficulty, savedAt: Date.now() }; store.flush();
};
function endRun(won: boolean) {
  const st = store.data.stats;
  if (won) { st.wins++; store.data.checkpoint = null; audio.setMood('dawn'); } else { st.deaths++; audio.play('death'); }
  st.bestWave = Math.max(st.bestWave, sim.wave); st.kills += sim.kills; st.seconds += Math.max(0, (performance.now() - runStart) / 1000);
  store.flush();
}
function runStats() {
  const secs = Math.max(0, Math.round((performance.now() - runStart) / 1000)), mm = Math.floor(secs / 60), ss = String(secs % 60).padStart(2, '0');
  const cell = (k: string, v: string) => `<div><b>${v}</b><span>${k}</span></div>`;
  return cell('WAVE', String(sim.wave).padStart(2, '0')) + cell('SCORE', format(sim.score)) + cell('ELIMINATED', sim.kills.toLocaleString()) + cell('TIME', `${mm}:${ss}`) + cell('WEAPONS', `${sim.ownedCount}/${WEAPONS.length}`) + cell('DIFFICULTY', DIFFICULTY[store.data.settings.difficulty].label);
}
function renderHome() {
  const cp = store.data.checkpoint;
  $('continue').classList.toggle('hidden', !cp); if (cp) $('continue-wave').textContent = 'WAVE ' + String(cp.wave).padStart(2, '0');
  $('continue').title = cp ? `Resume at the start of wave ${cp.wave} with ${shortMoney(cp.cash)}, ${cp.owned.filter(Boolean).length} weapons (${DIFFICULTY[cp.difficulty].label})` : '';
  $('home-best').textContent = best > 0 ? `BEST ${format(best)}${store.data.stats.bestWave ? ' · WAVE ' + store.data.stats.bestWave : ''}` : '';
}
function resumeCheckpoint() {
  const cp = store.data.checkpoint; if (!cp || !loaded) return;
  audio.unlock(); closeShop(false); audio.setMood('night');
  if (cp.difficulty !== store.data.settings.difficulty) { store.data.settings.difficulty = cp.difficulty; applySettings(); }
  sim.restore(cp); beginRun(); lastSig = ''; lastMode = ''; hud();
  toast(`WAVE ${String(cp.wave).padStart(2, '0')}`, 'CHECKPOINT LOADED · GET READY', 'wave');
}
$('continue').addEventListener('click', () => { resumeCheckpoint(); $('continue').blur(); });
$('retry-wave').addEventListener('click', () => { resumeCheckpoint(); $('retry-wave').blur(); });
$('to-menu').addEventListener('click', () => { closeShop(false); audio.setMood('night'); sim.reset(); scene.resetFx(); lastSig = ''; lastMode = ''; hud(); $('play').focus(); });

// ── First-run hints: each one appears once, when it becomes relevant ──
let hintShown = 0;
function onboarding() {
  const now = performance.now(); if (now - hintShown < 6000 || now - runStart < 4000) return;
  const show = (id: string, title: string, sub: string) => { if (store.seen(id)) return false; store.markSeen(id); hintShown = now; toast(title, sub, 'unlock'); return true; };
  const next = sim.nextMod;
  if (next !== null && sim.cash >= WEAPONS[next].price && show('afford', 'NEW WEAPON AFFORDABLE', 'PRESS E OR RIGHT-CLICK · ARMORY')) return;
  if (sim.player.hp <= 45 && show('lowhp', 'RUNNING HOT', 'MEDKITS DROP FROM ENEMIES · FIELD MEDIC IN THE ARMORY')) return;
  if (sim.lull > 0 && sim.wave >= 2 && show('breather', 'BREATHER', 'A FEW SECONDS BETWEEN WAVES · SHOP, RELOAD, RESET')) return;
  if (sim.wave >= 3 && sim.jetFuel >= 1 && show('jet', 'JETPACK', 'HOLD SPACE TO FLY OVER THE CROWD')) return;
  if (sim.wave >= 2 && show('checkpoint', 'CHECKPOINT SAVED', 'EVERY WAVE · IF YOU FALL, RETRY FROM HERE')) return;
}

// ── Settings: persisted, applied live ──
let settingsOpen = false, resumeAfterSettings = false, settingsReturn: HTMLElement | null = null;
const setEl = $('settings');
function applySettings() {
  const s = store.data.settings;
  audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
  sim.difficulty = { hp: DIFFICULTY[s.difficulty].hp, dmg: DIFFICULTY[s.difficulty].dmg };
  scene.opts = { shake: s.shake, flashes: s.flashes, damageNumbers: s.damageNumbers };
  for (const input of setEl.querySelectorAll<HTMLInputElement>('input[data-set]')) {
    const k = input.dataset.set as keyof Settings;
    if (input.type === 'range') { input.value = String(Math.round((s[k] as number) * 100)); (input.nextElementSibling as HTMLOutputElement).textContent = input.value; }
    else input.checked = s[k] as boolean;
  }
  for (const b of setEl.querySelectorAll<HTMLButtonElement>('[data-diff]')) { const on = b.dataset.diff === s.difficulty; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
  const midRun = sim.mode === 'playing' || sim.mode === 'paused';
  $('diff-note').textContent = DIFFICULTY[s.difficulty].note + (midRun ? ' Applies to enemies that spawn from now on.' : '');
  $('save-state').textContent = store.ok ? 'PROGRESS SAVES ON THIS DEVICE' : 'SAVING UNAVAILABLE (PRIVATE MODE?)';
}
function openSettings() {
  if (settingsOpen) return;
  settingsOpen = true; settingsReturn = document.activeElement as HTMLElement | null;
  resumeAfterSettings = sim.mode === 'playing'; if (resumeAfterSettings) sim.mode = 'paused';
  applySettings(); setEl.classList.remove('hidden'); setEl.querySelector<HTMLElement>('input')?.focus(); hud();
}
function closeSettings() {
  if (!settingsOpen) return;
  settingsOpen = false; setEl.classList.add('hidden'); store.flush();
  if (resumeAfterSettings && sim.mode === 'paused') sim.mode = 'playing';
  lastMode = ''; hud(); settingsReturn?.focus?.();
}
function trapFocus(e: KeyboardEvent, root: HTMLElement) {
  const els = [...root.querySelectorAll<HTMLElement>('button:not(:disabled),input')]; const first = els[0], last = els.at(-1);
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
}
setEl.addEventListener('input', e => {
  const t = e.target as HTMLInputElement, k = t.dataset.set as keyof Settings; if (!k) return;
  const s = store.data.settings as unknown as Record<string, number | boolean>;
  s[k] = t.type === 'range' ? Number(t.value) / 100 : t.checked; applySettings(); store.commit();
  if (t.type === 'range') { audio.unlock(); audio.play('ui'); }
});
let resetArmed = 0;
setEl.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!b) { if (e.target === setEl) closeSettings(); return; }
  if (b.dataset.set === 'close') closeSettings();
  else if (b.dataset.diff) { store.data.settings.difficulty = b.dataset.diff as Difficulty; applySettings(); store.commit(); audio.play('ui'); }
  else if (b.dataset.set === 'reset') {
    if (performance.now() - resetArmed > 3000) { resetArmed = performance.now(); b.textContent = 'CLICK AGAIN TO ERASE BEST, CHECKPOINT AND HINTS'; window.setTimeout(() => { b.textContent = 'RESET PROGRESS'; }, 3000); return; }
    resetArmed = 0; store.resetProgress(); best = bestAtRunStart = 0; b.textContent = 'PROGRESS ERASED'; renderHome(); hud();
  }
});
for (const id of ['settings-btn', 'home-settings', 'overlay-settings']) $(id).addEventListener('click', () => { audio.unlock(); openSettings(); });

audio.setEnabled(!store.data.muted); syncSoundButton();
applySettings(); renderHome();
scene.onLoad = p => {
  const play = $<HTMLButtonElement>('play'); $('load-bar').style.width = Math.round(p * 100) + '%';
  if (p >= 1 && !loaded) { loaded = true; play.disabled = false; play.removeAttribute('aria-busy'); play.querySelector('.play-label')!.textContent = 'PLAY'; play.classList.add('ready'); }
};
window.addEventListener('pagehide', () => store.flush());
qa = installQA(sim, store, () => { lastSig = ''; hud(); });
scene.onHud = hud; hud();
new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: 1440, height: 810, backgroundColor: '#20192f',
  render: { antialias: true, pixelArt: false, roundPixels: false },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 120, smoothStep: true }, scene: [scene], audio: { noAudio: true }, input: { activePointers: 3 },
});
// Explicit opt-in introspection for local smoke tests; absent in production.
if (import.meta.env.DEV) (window as unknown as { __neon: { sim: Simulation; scene: StreetScene } }).__neon = { sim, scene };
