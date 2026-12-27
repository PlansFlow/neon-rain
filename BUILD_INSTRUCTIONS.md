# Build instructions

Requirements: Node.js 20 or newer (CI uses 22) and npm.

```bash
npm ci                 # install exact dependencies
npm run dev            # dev server at http://localhost:5173 (dev hook window.__neon available)
npm test               # simulation, combat and systems tests (node:test via tsx)
npx tsc --noEmit       # type-check
npm run build          # production build into dist/
npm run preview        # serve dist/ locally
```

## GitHub Pages (live build)
Every push to `main` runs `.github/workflows/pages.yml`: `npm ci` → `npm test` → type-check → `vite build --base=/<repo-name>/` → deploy to Pages.
Live: https://plansflow.github.io/neon-rain/ — the tester build is the same URL with `?qa=1`.

To build for another sub-path: `npx vite build --base=/your-path/`. Assets resolve from `import.meta.env.BASE_URL`, so any base works.

## Save data
One localStorage key: `neon-rain:save` (versioned JSON: best score, settings, mute, seen hints, checkpoint, lifetime stats). To start fresh: Settings → RESET PROGRESS (click twice). Settings and mute are kept. Or clear site data in the browser.
