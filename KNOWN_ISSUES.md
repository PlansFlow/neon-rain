# Known issues

Open items, ordered by impact. None blocks a full playthrough.

1. **One-frame hitch on mass spawns or kills.** In the stress test (+150 enemies at once while firing the top weapon), one frame took 167 ms. The rest of that 6 s window ran at 58 FPS, p99 17.7 ms. Normal waves cap alive enemies at 90 and spawn in small groups, so play shouldn't hit this. It's likely the first-time creation of pooled sprites and particle bursts in a single frame. Next step: pre-warm the pools.
2. **Late-game balance (waves 40–50) isn't proven by a human playthrough.** It's tuned with scripted bots and measured weapon DPS. A tester should report how waves 38–50 feel on each difficulty.
3. **Changing difficulty mid-run only affects enemies that spawn afterwards.** The settings dialog says so. A checkpoint resumes on the difficulty it was saved with.
4. **Enemies can be hit slightly off-screen** (up to about 230 px past the right edge) by piercing and homing shots. Cosmetic: numbers and bursts appear where you can't see them.
5. **Some effects keep animating behind the pause screen** (rain, particles, damage numbers) while explosions freeze. Cosmetic.
6. **Bundle size.** 1.63 MB JS (392 kB gzipped), mostly Phaser, in one chunk. The first load on slow mobile connections takes a few seconds, and the loading bar covers it.
7. **Full screen isn't available on iPhone Safari** (a browser limitation, so the button is hidden). The built-in preview pane in the Claude app also blocks it.
8. **Unreachable code** remains in the simulation (an unused truck-finale win path, an always-false rain clause). Harmless. Left in place to avoid an unneeded rewrite.
