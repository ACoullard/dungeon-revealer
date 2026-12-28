# AGENTS.md

Fork of dungeon-revealer (upstream is dead): a web app for revealing fog-of-war maps to players. The UI is built on shadcn/ui and the map renderer on PixiJS.

## Layout

- `server/`: Express + Socket.IO + GraphQL (gqtx, live queries) backend, TypeScript. Data in SQLite (`node:sqlite`, synchronous) + files under `DATA_DIRECTORY` (default `./data`). Library functions (`*-lib.ts`, `*-db.ts`) take their dependencies as the first argument (resolvers pass the GraphQL context) and throw on failure; rows, cursors and stored JSON are decoded with zod. `node:sqlite` rejects unknown named parameters and double-quoted string literals, so bind only the parameters a query uses.
- Relay conventions: queries render under a `React.Suspense` + `ErrorBoundary` (`src/error-boundary.tsx`). Non-live queries that refresh (`store-and-network`) are loaded with `useQueryReference` (`src/relay-utilities.ts`) in the component owning their variables and read with `usePreloadedQuery`; it loads in a transition, so old results stay visible, and `null` variables skip the query. With `useLazyLoadQuery`, Relay can cache a refresh that returns after unmount without retaining its data, so a later mount reads missing data. `@live` queries are loaded the same way with `useLiveQueryReference`, which disposes each load once a newer one renders or on unmount: Relay doesn't recognize our `@live` directive (its artifacts lack `metadata.live`), so its own hooks never cancel a live query, and a later load with the same variables joins the still-running request and waits on data the garbage collector removed. `useLazyLoadQuery` stays for `store-or-network`/`store-only` ones. `useAsyncMutation` returns a promise.
- Map tiles: `server/map-tiles.ts` generates DeepZoom pyramids (sharp) in the background into `maps/<id>/tiles/<content-hash>/`, exposed as `Map.mapImage.tiles`. Delete a `tiles/` folder to force regeneration.
- Token selection (`src/shared-token-state.tsx`) holds token ids; `src/shared-token-menu.tsx` builds the property panel from Relay data and applies edits to the Relay store immediately (`useApplyTokenChangesLocally`). Token `notes` are DM-only: GraphQL resolves them to `null` for players and REST responses for players go through `toPlayerMap` (`server/maps.ts`), which also drops hidden tokens.
- Token Bag (`server/token-bag-lib.ts`, `src/dm-area/token-bag/`): DM presets in the `token_bag_items` table. A template copy is an ordinary map token whose `bagItemId` records its template. A unique token is stored once, in its item (label, color, image, notes, note link, monster link); each map it is on holds a placement in `placements` of its `settings.json` with only the per-map properties (position, size, rotation, visibility, locks). Readers get map tokens from `getMapView`, which resolves placements into tokens keeping the placement id, so read map tokens through it rather than `map.tokens`. DM token edits go through `updateMapTokens`: the map store applies only placement properties to placements, and shared ones are written to the item, invalidating every map it is on. Sizes are stored in grid cells. `TokenBagContextProvider` wraps the DM's app shell, so note and stat block windows can add templates (`add-to-token-bag-menu.tsx`).
- `src/`: React 19 frontend in StrictMode, so effects mount twice in development (Vite 8, Relay 21 with the official `react-relay` hooks, Tailwind + shadcn/ui). `graphql` tags are compiled by `babel-plugin-relay` (see `vite.config.mts`, `relay.config.js`). DM UI in `src/dm-area/`; DM tool settings live in React contexts in `src/map-tools/`.
- UI: Tailwind v4 (`src/index.css` holds the theme tokens and base styles) and shadcn/ui components in `src/components/ui/` (new-york style, `components.json`), lucide icons, sonner toasts. `@/` aliases `src/`; merge classes with `cn` from `@/lib/utils`. Icon-only buttons use `IconButton` (`src/components/icon-button.tsx`, label + tooltip). CSS from `<style>` blocks in notes is scoped and injected unlayered (`src/hooks/use-user-style-sheet.ts`), so it overrides the `.note-content` styles.
- Map renderer: `src/map-engine/`, an imperative PixiJS 8 `MapEngine` (tiles, fog, tokens, grid, pings, tools) driven by the `pixi-map-view.tsx` wrapper, which feeds it Relay data and turns its events into mutations. The fog is a GPU render texture mirrored by a worker (`fog.worker.ts`) that replays each edit on an OffscreenCanvas and encodes the PNG.
- Table display (`/display`, `src/display-area.tsx`): a locked view of the live map, with the player password but no chat user and outside the one-tab-at-a-time rule (`useSocketAuthentication`). The DM sends their visible area (G, `src/dm-area/table-display.ts`), stored per map as `displayView`; connected displays register their size (`server/display-sessions.ts`, in memory) so the DM's map outlines what each shows. `src/map-engine/display-view.ts` holds the geometry: a display frames the area at `coverScale` (a non-interactive `MapEngine` has no zoom limits for this), showing `fitAspect` of it.
- Keyboard shortcuts: keys are defined in `src/keyboard-shortcuts.ts` (also the editable-target/modal guard). The map engine handles navigation (WASD/arrows, Space/Alt drag, Ctrl +/-/0) for DM and players; DM commands are bound with `useKeyboardShortcuts` in `src/dm-area/dm-map-keyboard-shortcuts.tsx`. Token copy/paste/delete live in `src/map-token-actions.ts`, shared with the context menu. Update the README shortcut table with them.
- Compendium: `server/compendium/` imports 5etools-format data into SQLite: every named entity raw, plus monsters resolved (`_copy`, `_templates`, `_mod`) with their fluff and legendary group. Searches scan the summary rows of every monster (`compendium_monsters`); keep the stat block JSON out of them, in `compendium_monster_details`. The DM chooses one server folder per rules edition (`compendium_sources`, browsed with the `compendiumFolder` query), and its dataset is named after the edition. Each monster also has an edition, decided per source: sources in `server/compendium/rules-2014-sources.ts` (closed list) are 2014; others are 2024 if they use 2024-only tags such as `{@atkr}` or are official books in the folder's `books.json`/`adventures.json`, else homebrew and 2014; queries take the DM's edition (`CompendiumEdition`, kept in localStorage by `src/compendium/compendium-edition.tsx`) and use only that edition's dataset when both are imported, so a uid may exist once per edition. The frontend in `src/compendium/` renders stat blocks; tokens link to a monster by uid (`monsterId`, DM only like `notes`). Fixtures are synthetic; no official content goes in the repo.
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
- `npm run test:e2e`: builds the frontend, then runs Playwright (`e2e/`). Rerun without rebuilding via `npx playwright test --project=e2e` when only tests changed. ~3 min.
- `npm run test:perf`: map load / fog save timings for 2048² and 12000² maps, and monster search while typing. Log notable changes in `e2e/PERF.md`.
- `npm run test:screens`: screenshots of each screen into `.screens/<SCREENS_LABEL or "current">/` for visual review; compare runs with different labels.
- `docker build .`: production image (amd64/arm64 published to ghcr.io by `.github/workflows/build-docker.yml` on pushes to master and `v*` tags).

## E2E suite

- `e2e/start-server.ts` serves `build/` from a backend on a temp copy of `e2e/fixtures/data` (created with 1.17.1: two maps with fog, tokens, grid, a token image, a note). Servers: `E2E_PORT` (environment or `.env.local`, default 3100) open, `E2E_PORT + 1` with `DM_PASSWORD=dm-secret` / `PC_PASSWORD=pc-secret`. `e2e/support/fixture.ts` documents ids and sample points.
- Map assertions sample screenshot pixels at image coordinates (`imageToScreen` assumes the initial fitted view: map centered in 95% of the canvas). Don't pan or zoom in tests.
- Tests that change data create their own map via the Map Library; tests reading fixture maps reset the active map first.
- On Windows the config forces GPU WebGL (D3D11); without it headless Chromium uses SwiftShader and each screenshot takes ~3.5s (as in CI).

## Worktrees

Each worktree needs `npm ci` and `npm run setup` (plus `npm run build:frontend` for e2e). To run servers in several worktrees at once, give each a `.env.local` with distinct ports, e.g. `PORT=3010`, `FRONTEND_PORT=4010`, `E2E_PORT=3110`. Unit tests don't bind ports and can always run in parallel.

## Browser testing (Playwright MCP)

- MCP scripts can only touch files under the repo (use `.playwright-mcp/`). Its file-chooser interception breaks `waitForEvent('filechooser')` in `browser_run_code`; set files on the input or use `browser_file_upload`.
- DM flow: Map Library → Create New Map (file chooser) → Create Map → Load Map. Toolbar: Move (V), Brush (B), Area (M), Mark (P), Token (T), Reveal/Shroud (X toggles), Shroud All (confirm dialog), Clear All.
- Send fog to players: Ctrl+S in the DM view (`POST /api/map/:id/send`). Verify by opening `/` in a separate browser context; only revealed areas are visible.
- The DM's map comes from localStorage `loadedMapId`, JSON-encoded: `localStorage.setItem('loadedMapId', JSON.stringify(id))` via `addInitScript`. Otherwise it defaults to the live map.
- Map content is a WebGL canvas, invisible to accessibility snapshots. Use screenshots, and drive tools with `page.mouse` drags.
- Expected noise: 404 on `/api/map/:id/fog` for maps with no fog yet.
- Server request log (morgan) confirms saves: `POST /api/map/:id/fog` after each brush/area stroke.
