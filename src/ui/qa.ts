import type { Simulation } from '../game/simulation';
import type { Store } from '../game/storage';
import { WAVE_QUOTA, FINAL_WAVE } from '../game/enemies';
import { WEAPONS } from '../game/weapons';

/**
 * Tester tools, only when the page is opened with ?qa=1 (or in the dev server with ?qa).
 * A small panel: FPS and worst frame over the last second, live object counts, and shortcuts to reach any part of
 * the game quickly. Nothing here is reachable in a normal session, and a QA session never records a best score.
 */
export function installQA(sim: Simulation, store: Store, refresh: () => void): boolean {
  const q = new URLSearchParams(location.search);
  if (!q.has('qa') || (q.get('qa') !== '1' && !import.meta.env.DEV)) return false;
  const el = document.createElement('div'); el.id = 'qa';
  el.innerHTML = `<b>QA</b><pre id="qa-stats">…</pre>
    <div><input id="qa-wave" type="number" min="1" max="${FINAL_WAVE}" value="10" aria-label="Wave"/><button data-qa="wave">GO TO WAVE</button></div>
    <div><button data-qa="cash">+$1M</button><button data-qa="all">ALL WEAPONS</button><button data-qa="kill">KILL ALL</button></div>
    <div><button data-qa="god">GOD: OFF</button><button data-qa="stress">+150 ENEMIES</button><button data-qa="die">DIE</button></div>
    <div><button data-qa="corrupt">CORRUPT SAVE</button><button data-qa="hide">HIDE</button></div>`;
  document.body.appendChild(el);
  // FPS sampling: frames in the last second and the worst frame time
  let frames: number[] = [], last = performance.now();
  const loop = (t: number) => { frames.push(t - last); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.setInterval(() => {
    const total = frames.reduce((a, b) => a + b, 0) || 1, fps = frames.length * 1000 / total, worst = Math.max(0, ...frames); frames = [];
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    (el.querySelector('#qa-stats') as HTMLElement).textContent =
      `FPS ${fps.toFixed(0)}  worst ${worst.toFixed(1)}ms\nmode ${sim.mode}  wave ${sim.wave}  lull ${sim.lull.toFixed(1)}\nenemies ${sim.enemies.length}  bullets ${sim.bullets.length}  shots ${sim.enemyShots.length}` +
      (heap ? `\nheap ${(heap / 1048576).toFixed(0)} MB` : '') + `\nsave ${store.ok ? 'ok' : 'blocked'}  diff ${sim.difficulty.hp}`;
  }, 1000);
  el.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-qa]'); if (!b) return; b.blur();
    const act = b.dataset.qa;
    if (sim.mode === 'ready' && act !== 'hide' && act !== 'corrupt') sim.start();
    if (act === 'cash') sim.cash += 1_000_000;
    else if (act === 'all') { sim.cash += WEAPONS.reduce((a, w) => a + w.price, 0); WEAPONS.forEach((_, i) => sim.buy(i)); }
    else if (act === 'kill') { for (const en of sim.enemies) if (en.kind !== 'applicant') en.hp = 0; }
    else if (act === 'god') { sim.god = !sim.god; b.textContent = 'GOD: ' + (sim.god ? 'ON' : 'OFF'); }
    else if (act === 'die') { sim.god = false; sim.player.invulnerable = 0; sim.hurtPlayer(1000); }
    else if (act === 'stress') { for (let i = 0; i < 150; i++) sim.spawnEnemy(undefined, i % 7 === 0 ? 'heavy' : 'runner'); }
    else if (act === 'wave') {
      const w = Math.max(1, Math.min(FINAL_WAVE, Number((el.querySelector('#qa-wave') as HTMLInputElement).value) || 1));
      sim.enemies = []; sim.kills = WAVE_QUOTA.slice(0, w - 1).reduce((a, n) => a + n, 0) - (w > 1 ? 1 : 0);
      if (w > 1) sim.spawnEnemy(sim.player.x + 200, 'runner').hp = 1; // one weak enemy: killing it starts the wave normally
    } else if (act === 'corrupt') { try { localStorage.setItem('neon-rain:save', '{"best":"broken","checkpoint":{"wave":"x"},'); } catch { /* blocked */ } b.textContent = 'RELOAD TO TEST'; }
    else if (act === 'hide') el.remove();
    refresh();
  });
  return true;
}
