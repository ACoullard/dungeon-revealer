# AGENTS.md

Fork of dungeon-revealer (upstream is dead): a web app for revealing fog-of-war maps to players. A rewrite is underway: UI to shadcn/ui, map renderer to PixiJS.

## Layout

- `server/`: Express + Socket.IO + GraphQL (gqtx, live queries) backend, TypeScript. Data in SQLite + files under `DATA_DIRECTORY` (default `./data`).
- `src/`: React 17 frontend (Vite 2, Relay via `relay-hooks`, Chakra 1 + Emotion). Map renderer: `src/map-view.tsx`, tools in `src/map-tools/`, DM UI in `src/dm-area/`.
- `type-definitions.graphql`: schema used by relay-compiler. Regenerate with `npm run write-schema` after server schema changes.
- `src/**/__generated__`, `server/version.ts`, `.env`, `public/monaco-editor`, `build/`: generated, gitignored.

## Setup (Node 16 required)

Native/old deps break on newer Node. Use nvm and put Node 16 on PATH for your shell only; don't change the global version.

```bash
npm ci
node scripts/prebuild.js                  # server/version.ts + .env
node scripts/copy-monaco-editor-files.js  # public/monaco-editor
npm run relay-compiler                    # src/**/__generated__ (rerun after changing graphql`` tags)
npx vite build --base=./                  # REQUIRED once: server reads build/index.html + favicon at boot
```

## Run

```bash
DATA_DIRECTORY=/some/scratch/dir npm run start:server:dev   # :3000, auto-restarts
npm run start:frontend:dev                                  # :4000, proxies /api and /files to :3000
```

- Open `http://localhost:4000/dm` (DM) and `http://localhost:4000/` (player). No auth unless `DM_PASSWORD`/`PC_PASSWORD` are set.
- First load after starting Vite returns 408s while it re-bundles deps; reload once.
- `:3000` serves the last `vite build` (production bundle). It's useful for perf comparisons; dev makes ~250 module requests vs 23.
- Use a scratch `DATA_DIRECTORY` for testing so `./data` isn't polluted.

## Checks

- `npx tsc --noEmit -p .` (frontend, ~30s) and `npx tsc --noEmit -p server` (~8s)
- `npm test`: Jest, fast
- `npm run eslint` only lints `.js` files; TS is not linted.

## Browser testing (Playwright)

- DM flow: Map Library → Create New Map (file chooser) → Create Map → Load Map. Toolbar: Move, Brush, Area, Mark, Token, Reveal/Shroud, Shroud All (confirm dialog), Clear All.
- Send fog to players: Ctrl+S in the DM view (`POST /api/map/:id/send`). Verify by opening `/` in a separate browser context; only revealed areas are visible.
- The DM's map comes from localStorage `loadedMapId`, JSON-encoded: `localStorage.setItem('loadedMapId', JSON.stringify(id))` via `addInitScript`. Otherwise it defaults to the live map.
- Map content is a WebGL canvas, invisible to accessibility snapshots. Use screenshots, and drive tools with `page.mouse` drags.
- Expected noise: 404 on `/api/map/:id/fog` for maps with no fog yet; "Error occurred while trying to decode value" from `brush-map-tool.tsx` when nothing is saved.
- Server request log (morgan) confirms saves: `POST /api/map/:id/fog` after each brush/area stroke.
