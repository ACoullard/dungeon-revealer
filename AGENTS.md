# AGENTS.md

Fork of dungeon-revealer (upstream is dead): a web app for revealing fog-of-war maps to players. The UI is built on shadcn/ui and the map renderer on PixiJS.

## Layout

- `server/`: Express + Socket.IO + GraphQL (gqtx, live queries) backend, TypeScript. Data in SQLite (`node:sqlite`, synchronous) + files under `DATA_DIRECTORY` (default `./data`). Library functions (`*-lib.ts`, `*-db.ts`) take their dependencies as the first argument (resolvers pass the GraphQL context) and throw on failure; rows, cursors and stored JSON are decoded with zod. `node:sqlite` rejects unknown named parameters and double-quoted string literals, so bind only the parameters a query uses.
- `src/`: React 19 frontend in StrictMode, so effects mount twice in development (Vite, Relay with the official `react-relay` hooks). `graphql` tags are compiled by `babel-plugin-relay`. DM UI in `src/dm-area/`, map renderer in `src/map-engine/` (an imperative PixiJS `MapEngine` driven by `pixi-map-view.tsx`), compendium in `server/compendium/` and `src/compendium/`.
- Relay: queries render under `React.Suspense` + `ErrorBoundary` (`src/error-boundary.tsx`). Load refreshing queries with `useQueryReference` and `@live` queries with `useLiveQueryReference` (`src/relay-utilities.ts`), read with `usePreloadedQuery`. Don't use `useLazyLoadQuery` for either: after an unmount it can leave the store missing data that a later mount never refetches (see the hooks' docblocks). It's fine for `store-or-network`/`store-only` queries.
- UI: Tailwind v4 (theme tokens in `src/index.css`) and shadcn/ui components in `src/components/ui/`, lucide icons, sonner toasts. `@/` aliases `src/`; merge classes with `cn` from `@/lib/utils`. Icon-only buttons use `IconButton` (`src/components/icon-button.tsx`).
- Token `notes` and monster links are DM-only: GraphQL resolves them to `null` for players, and REST responses for players go through `toPlayerMap` (`server/maps.ts`), which also drops hidden tokens. Keep both paths in step when adding DM-only token data.
- Map tokens: read them through `getMapView` (not `map.tokens`, which lacks Token Bag placements) and write DM edits through `updateMapTokens` (both in `server/token-bag-lib.ts`).
- Keyboard shortcuts are defined in `src/keyboard-shortcuts.ts`; update the README shortcut table when changing them.
- Compendium fixtures are synthetic: no official 5e content goes in the repo.
- Map tiles are generated in the background into `maps/<id>/tiles/`; delete that folder to force regeneration.
- `type-definitions.graphql`: schema used by relay-compiler. Regenerate with `npm run write-schema` after server schema changes.
- `src/**/__generated__`, `server/version.ts`, `.env`, `public/monaco-editor`, `build/`: generated, gitignored.

## Setup (Node 24, see `.nvmrc`)

```bash
npm ci
npm run setup           # server/version.ts, .env, public/monaco-editor, src/**/__generated__
npm run build:frontend  # only needed for :3000 / e2e; dev uses Vite on :4000
```

Rerun `npm run relay-compiler` after changing graphql`` tags.

## Run

```bash
DATA_DIRECTORY=/some/scratch/dir npm run start:server:dev   # :3000, auto-restarts
npm run start:frontend:dev                                  # :4000, proxies /api and /files to :3000
```

- Open `http://localhost:4000/dm` (DM) and `http://localhost:4000/` (player). No auth unless `DM_PASSWORD`/`PC_PASSWORD` are set.
- The first load after starting Vite may re-optimize dependencies and reload the page; reload once if it stays blank.
- `:3000` serves the last `vite build` (production bundle). It's useful for perf comparisons; dev serves hundreds of unbundled modules.
- Use a scratch `DATA_DIRECTORY` for testing so `./data` isn't polluted.
- `.env.local` (gitignored, optional) configures this checkout: `PORT` (backend, default 3000), `FRONTEND_PORT` (Vite, default 4000; proxies to `PORT`), `DATA_DIRECTORY`, passwords. `start:server:dev`, `npm start` and Vite read it.

## Checks

- `npx tsc --noEmit -p .` (frontend, ~30s), `npx tsc --noEmit -p server` (~8s), `npx tsc -p e2e`
- `npm test`: Vitest unit tests plus `server/routes.spec.ts` (supertest against the real server on a copy of the e2e fixture data)
- `npm run lint`: ESLint (typescript-eslint + react-hooks). Pre-existing violations are baselined in `eslint-suppressions.json`; new code must be clean. After removing or fixing legacy code, run `npx eslint . --prune-suppressions` to shrink the baseline.
- `npm run test:e2e`: builds the frontend, then runs Playwright (`e2e/`). Rerun without rebuilding via `npx playwright test --project=e2e` when only tests changed. ~4 min.
- `npm run test:perf`: timing benchmarks (`e2e/perf.spec.ts`). Log notable changes in `e2e/PERF.md`.
- `npm run test:screens`: screenshots of each screen into `.screens/<SCREENS_LABEL or "current">/` for visual review; compare runs with different labels.
- `docker build .`: production image (amd64/arm64 published to ghcr.io by `.github/workflows/build-docker.yml` on pushes to master and `v*` tags).

## E2E suite

- `e2e/start-server.ts` serves `build/` from a backend on a temp copy of `e2e/fixtures/data` (created with 1.17.1: two maps with fog, tokens, grid, a token image, a note). Servers: `E2E_PORT` (environment or `.env.local`, default 3100) open, `E2E_PORT + 1` with `DM_PASSWORD=dm-secret` / `PC_PASSWORD=pc-secret`. `e2e/support/fixture.ts` documents ids and sample points.
- Map assertions sample screenshot pixels at image coordinates (`imageToScreen` assumes the initial fitted view: map centered in 95% of the canvas). Don't pan or zoom in tests.
- Tests that change data create their own map via the Map Library; tests reading fixture maps reset the active map first.
- On Windows the config forces GPU WebGL (D3D11); without it headless Chromium uses SwiftShader and each screenshot takes ~3.5s (as in CI).

## Worktrees

Each worktree needs `npm ci`, `npm run setup` (plus `npm run build:frontend` for e2e) and, to run servers alongside other checkouts, a `.env.local` with distinct `PORT`, `FRONTEND_PORT` and `E2E_PORT`. Unit tests don't bind ports and can always run in parallel.

## Browser testing (Playwright MCP)

- The MCP browser is shared by every agent in a session. Agents working in parallel should drive their own Chromium with the repo's `playwright` package instead.
- MCP scripts can only touch files under the repo (use `.playwright-mcp/`). Its file-chooser interception breaks `waitForEvent('filechooser')` in `browser_run_code`; set files on the input or use `browser_file_upload`.
- DM flow: Map Library → Create New Map (file chooser) → Create Map → Load Map.
- Send fog to players: Ctrl+S in the DM view (`POST /api/map/:id/send`). Verify by opening `/` in a separate browser context; only revealed areas are visible.
- The DM's map comes from localStorage `loadedMapId`, JSON-encoded: `localStorage.setItem('loadedMapId', JSON.stringify(id))` via `addInitScript`. Otherwise it defaults to the live map.
- Map content is a WebGL canvas, invisible to accessibility snapshots. Use screenshots, and drive tools with `page.mouse` drags.
- Expected noise: 404 on `/api/map/:id/fog` for maps with no fog yet.
- Server request log (morgan) confirms saves: `POST /api/map/:id/fog` after each brush/area stroke.
