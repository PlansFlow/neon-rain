# Changelog

## 1.2.0 — Focus HUD, no music (2026-12-27)
- **The game is the focus.** The combat HUD is now small, translucent panels on the edges: wave top-left, HP / dash / jet bottom-left, ammo bottom-right, abilities a slim column of key tiles on the right (state on hover / under the key), and score with quiet buttons top-right (full opacity on hover). The middle of the screen is street only.
- Removed the duplicate wave / HP strip and objective line that showed during pause. The weapon locker no longer covers the pause and game-over screens.
- **Pause and game over hide the combat HUD.** A clean centered card over a blurred street.
- Smaller boss bar and toasts.
- **Music removed** at the player's request. Effects and the rain ambience stay. The music slider is gone, and an old saved music setting is ignored.

## 1.1.0 — QA-ready build (2026-12-27)

### Added
- **Settings** (home screen, pause screen, header button, `O` key): master / music / effects volume, difficulty (Casual, Normal, Hardcore), screen shake, bright flashes, damage numbers. They apply live and are saved. Shake and flashes default to off under the system "reduce motion" setting.
- **Wave checkpoints.** The run is saved at the start of every wave. **CONTINUE · WAVE n** on the home screen and **RETRY WAVE n** on the game-over screen bring back your weapons, missiles, companions, cash and score from that point. You restart with at least 50 HP. Winning clears the checkpoint.
- **Run summary** on game over: wave, score, kills, time, weapons, difficulty, plus a NEW PERSONAL BEST banner. **MAIN MENU** on the pause and game-over screens.
- **Loading state.** PLAY shows asset-loading progress and stays disabled until the game is ready.
- **First-run hints**, shown once each when they become relevant: weapon affordable, low HP, breather, jetpack, checkpoint.
- **Ambience**: a synthesized rain bed that stops at the ending. New sounds for death, UI, checkpoint and cash. (Adaptive music shipped here and was removed in 1.2.0.)
- **QA panel** at `?qa=1`: FPS and worst frame, object counts, heap size, wave jump, cash, all weapons, kill all, god mode, +150 enemies stress test, instant death, save corruption test. QA sessions never record a best score.
- **Forgiving jumps.** A jump press up to 0.12 s before landing still jumps (jump buffer), and so does one up to 0.08 s after leaving the ground (coyote time).

### Changed
- Save data moved to one versioned, validated record (`neon-rain:save`). The old `neon-rain-best` score is migrated automatically on first load.
- Mute is now remembered between visits.
- Audio mix: separate buses for effects, music and ambience, a global voice budget, and slight pitch variation on repeated sounds. Audio suspends while the tab is hidden.
- Damage on Casual and Hardcore is rounded, so HP stays a whole number.
- The final fight's objective reads "DEFEAT THE APPLICATION" instead of a kill count.

### Fixed
See QA_REPORT.md for repro steps and root causes.
- Tapping the equipped weapon's number key, or swapping between two guns, reset the cooldown: about 20× fire rate.
- On the final ending card, Enter did nothing for keyboard players (Enter was cancelled globally on non-playing screens).
- After closing the shop with E, pressing Enter during combat reopened it.
- On pause and game-over screens, Enter on a focused button (sound, full screen, weapon tile) restarted the game instead of pressing that button.
- KEEP FIGHTING after the ending kept showing "FINAL WAVE" for 159 more kills. It now goes straight to wave 51.
- Unowned missile cards couldn't be bought from the keyboard (duplicate `role` attribute).
- Keyboard focus fell out of the shop dialog after every purchase or tab change.
- Heat (beam) weapons could buy ammo they never use.
- Leftover explosions, particles, damage numbers, queued abilities and the no-rain / warm-sky state carried into the next run.
- iPad or Surface with a mouse was forced into touch auto-aim. Touch detection no longer runs a media query every frame.
- Audio didn't recover after an iOS interruption (phone call, Siri). The pause button didn't unlock audio.
- A stored best score of "Infinity" (or other garbage) showed forever.
- The best score was written to storage about 16 times a second while setting a record (now debounced).
- `.claude/launch.json` pointed the dev preview at port 3000, but Vite serves on 5173.
