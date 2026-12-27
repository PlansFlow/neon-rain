# QA checklist

Run on the live build. Use `?qa=1` for the tester panel (bottom-left) when a step says **[QA]**. Mark each line pass/fail with browser + OS.

## First launch / fresh install
- [ ] Clear site data, open the game. PLAY shows LOADING with a progress bar and can't be clicked until loaded.
- [ ] No CONTINUE button and no best score on a fresh install.
- [ ] Open the browser console: no errors during load.

## HUD (1.2)
- [ ] During play the middle of the screen is free: wave top-left, HP bottom-left, ammo bottom-right, ability keys on the right edge, score and buttons top-right.
- [ ] Pause and game over show only their card. No HUD panels behind it.
- [ ] Ability tiles: ready ones are lit, locked ones are dim, hovering shows the name. Clicking still works.
- [ ] There is no music. Effects and rain play, and the volume sliders are Master and Effects.

## Core loop
- [ ] PLAY → controls toast appears. A/D move, mouse aims, left click fires, Space jumps, hold Space flies (jet bar), Shift dashes.
- [ ] Jump buffer: press Space just before landing → you jump again immediately.
- [ ] Number keys 1–0 switch owned weapons. Rapidly tapping the equipped weapon's key does NOT increase its fire rate.
- [ ] G grenade, F missile (locked until bought), Q airstrike (locked until bought), X USE ALL (late game). Locked abilities explain where to buy them.
- [ ] Ability tiles are clickable. A locked tile opens the right shop tab.
- [ ] Wave clears → breather with NEXT WAVE countdown → next wave. Cash and ammo bonus arrive, no automatic healing.

## Shop
- [ ] E, B and right-click open and close it. Esc closes it. The game is paused while it's open.
- [ ] Keyboard only: Tab through cards, Enter buys a weapon, a missile card, a companion. Focus stays inside the shop after each purchase.
- [ ] Close with E, then press Enter in combat → the shop does NOT reopen.
- [ ] With a beam weapon equipped (e.g. LIGHTSPEED), AMMO SUPPLY is disabled and says no ammo is needed.

## Pause, settings, lifecycle
- [ ] Esc pauses and resumes. Switching tab or window pauses. Coming back, no keys are "stuck".
- [ ] Settings opens from home, pause, the header button and the O key. Opening it mid-run pauses; closing it resumes.
- [ ] Master / Effects sliders change audio live. Mute (M) survives a reload. Difficulty, shake, flashes and damage numbers survive a reload.
- [ ] Turning off screen shake / flashes: big explosions and boss deaths don't shake or flash.
- [ ] Full screen (V or the button) works on desktop Chrome, Firefox, Safari, Android Chrome. The button is hidden on iPhone.
- [ ] Resize the window and rotate a phone during play: the game rescales with nothing cut off.

## Checkpoints and game over
- [ ] Reach wave 2+, die → run summary (wave, score, kills, time, weapons, difficulty) and RETRY WAVE nn.
- [ ] RETRY WAVE → same wave, same weapons, cash and score, HP at least 50, a breather before enemies.
- [ ] Pause → MAIN MENU → home shows CONTINUE · WAVE nn. CONTINUE resumes.
- [ ] Beat your best → game over says NEW PERSONAL BEST.
- [ ] **[QA]** CORRUPT SAVE, then reload: the game loads normally with defaults, no crash, no CONTINUE.
- [ ] Settings → RESET PROGRESS (two clicks) clears best, checkpoint and hints, keeps volume.

## Late game and ending
- [ ] **[QA]** GO TO WAVE 49, clear it → wave 50 final boss: 3 phases, objective says DEFEAT THE APPLICATION.
- [ ] Ending cards advance with Enter AND with the mouse. On the last card Tab/Enter work on both buttons.
- [ ] KEEP FIGHTING → wave 51 · ENDLESS right away, with a breather first. NEW RUN → a fresh run with rain and normal sky.

## Stress and performance
- [ ] **[QA]** ALL WEAPONS + GOD ON + +150 ENEMIES (several times) while firing: FPS stays playable and nothing crashes. Note the FPS and worst frame from the panel.
- [ ] Leave a run going 20+ minutes (god mode): heap in the panel doesn't keep climbing, audio doesn't pile up.
- [ ] Spam G / F / Q / X and click ability tiles rapidly: no stuck states or duplicated looping sounds.
- [ ] Die during the airstrike, during USE ALL, during the boss's slow-motion death: restart is clean.

## Touch (phone / tablet)
- [ ] On-screen controls move, jump, dash, fire, grenade, missile, airstrike. Auto-aim targets the nearest enemy.
- [ ] iPad with a mouse: the mouse aims (no forced auto-aim).
