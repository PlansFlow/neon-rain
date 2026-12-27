# QA report — 1.1.0

Date: 2026-12-27. Every result below was actually run. Anything not run is listed under "Not tested".

## How it was tested
| Method | What it covers |
|---|---|
| `npm test`: 33 automated tests (was 23) | simulation, combat, waves, jetpack, save parsing/migration/corruption, checkpoint round-trip, difficulty, jump buffer, and three new regression tests |
| `tsc --noEmit` + `vite build --base=/neon-rain/` | type safety, production build |
| Independent code audit (separate agent, read-only, on commit 61740c7) | 15 findings with repros, some confirmed with scripts |
| Browser (Chromium pane, dev server) via the real DOM + dev hook | home/loading, settings, checkpoint → death → retry, pause → main menu → continue, shop focus, corrupt save on reload, frame-time stress |
| Node benchmark of the simulation, old vs new | CPU cost per tick |

## Bugs fixed (reproduced → root cause → fix → verified)
| # | Bug | Root cause | Verified by |
|---|---|---|---|
| 1 | Tapping the weapon's number key ≈ 20× fire rate | `select()` zeroed the cooldown, and holstered guns' cooldowns never ticked | Regression test: **20 volleys vs 1 on old code**, passes on new code |
| 2 | Ending's last card dead for keyboard players | global Enter handler `preventDefault()` on all non-playing screens | Enter now ignored when a button other than the main one has focus (code review; the ending itself wasn't replayed in the browser) |
| 3 | Enter in combat reopens the shop | closing the shop focused the shop button | Browser: E, E → focus on `BODY`, shop closed |
| 4 | "FINAL WAVE" for 159 kills after KEEP FIGHTING | wave counter and kill baseline not advanced | Regression test: wave 51, 0 kills into it, breather active |
| 5 | Missile cards not keyboard-buyable | duplicate `role` attribute (parser keeps the first) | Code fix (not re-run in browser) |
| 6 | Focus escapes the shop after purchase | `innerHTML` re-render drops focus to `<body>` | Focus is restored to the same control after render (code fix, not re-run in browser) |
| 7 | Beam weapons buy useless ammo | `buyAmmo` didn't check the weapon type | Regression test |
| 8 | Effects and state carry into the next run | only the simulation was reset | `resetFx()` on every new run, retry, continue and main menu |
| 9 | Mouse on touch-capable devices forced auto-aim | `(pointer: coarse)` matched hybrids, queried every frame | Now `(hover: none) and (pointer: coarse)`, cached with a change listener |
| 10 | Audio dead after iOS interruption | only `suspended` was resumed | Resumes any non-running state (not tested on iOS) |
| 11 | Corrupt or Infinity best score shown forever | `Number(x) || 0` | Browser: corrupt save + "Infinity" → loads clean, BEST 000000, no CONTINUE |
| 12 | Fractional HP on non-normal difficulty (found in my own change by the audit) | damage multiplier | Regression test |
| 13 | QA panel: `else` attached to the wrong `if` | dangling else | Caught by the TypeScript compiler, fixed |

## Browser results (current build)
- Home: LOADING → PLAY enabled after assets loaded. No console errors.
- Settings: renders, changes persist (`neon-rain:save`), opening mid-run pauses, Esc resumes.
- Checkpoint: wave 2 saved on wave start → death → summary shows `02 WAVE · 12 ELIMINATED · 1/35 WEAPONS · NORMAL` → RETRY WAVE 02 → playing wave 2 with a 1.5 s breather.
- Pause → MAIN MENU → home shows CONTINUE WAVE 02 → resumes wave 2.
- A real player session in the pane triggered the first-run hint "NEW WEAPON AFFORDABLE" as designed.

## 1.2.0 HUD check (browser screenshots, 1095×1003 pane)
- Play at wave 19: wave / HP / ammo / abilities / score sit on the edges. Nothing overlaps (one overlap, the header moving left when the logo was hidden, was found and fixed).
- Pause: only the RAIN CHECK card, centered, over the blurred street.
- Game over: the stats grid and RETRY WAVE / SETTINGS / MAIN MENU, centered, with no HUD behind.
- Not checked: phone-size layouts after the HUD change.

## Performance (measured)
**Rendering**, current build, Chromium at 60 Hz, 1095×1003 pane:
| Scenario | Avg FPS | p50 | p95 | p99 | worst |
|---|---|---|---|---|---|
| Idle wave 1, 4 s | 60.0 | 16.7 ms | 17.6 | 17.7 | 17.8 |
| Stress: wave 18, top weapon firing, +150 enemies at once, 6 s | 58.3 | 16.7 | 17.6 | 17.7 | **167** (one frame, see KNOWN_ISSUES #1) |

Heap after stress: 67 MB.

**Simulation CPU**, Node, 20 s of game time per scenario, two runs each:
| Scenario | Before (61740c7) | After |
|---|---|---|
| Wave 1, starter gun | 3.7–4.3 µs/tick | 3.8–4.0 µs/tick |
| Wave 30, all 35 weapons | 8.8–8.9 µs/tick | 7.8–8.2 µs/tick |
| Wave 45, 150 spawned | 4.1–4.3 µs/tick | 3.8–3.9 µs/tick |

No regression. The simulation uses well under 1% of a frame, so rendering sets the frame time.

**Bundle**: JS 1,609 → 1,630 kB (385 → 392 kB gzip), CSS 47.7 → 52.6 kB.

## Not tested (needs a human or a device)
- A full human playthrough to wave 50, and the ending cards replayed with the keyboard after the fix.
- Real devices: iPhone/iPad Safari, Android Chrome, touch controls, iOS audio interruption.
- Firefox and Safari desktop.
- Full screen (blocked in the testing pane).
- Listening tests of the new effects mix (music was removed in 1.2.0).
- Before/after render FPS (only the current build's render FPS was measured).
- Sessions longer than a few minutes.
