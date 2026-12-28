# Performance log

Measured with `npm run test:perf` (`e2e/perf.spec.ts`): production build, headless Chromium,
1280×800, DM area, median of 3 fresh page loads per map.

- **Map visible:** navigation until the map center is drawn.
- **Load longest / blocked:** longest main-thread task, and the sum of all tasks over 50 ms,
  during load plus 3 s.
- **Fog save longest:** longest main-thread task while "Shroud All" encodes and uploads the fog.

Numbers depend heavily on the machine; compare rows from the same machine only.

## Baseline: three.js renderer (2026-11-28)

Machine: Windows 11 laptop, AMD Radeon 680M (integrated), Chromium 125 (Playwright 1.44) with
the D3D11 backend.

| Map    | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | 1495 ms     | 106 ms       | 238 ms       | 0 ms             |
| 12000² | 3343 ms     | 219 ms       | 443 ms       | 142 ms           |

The 12000² test image is a flat PNG (560 KB); real maps of that size are tens of MB and decode
more slowly. An earlier manual run in a browser with software WebGL showed a single 1.2 s task
loading the 12000² map.

## After the platform upgrade (2026-11-28)

Same machine. Vite 8 production bundle, React 17, three.js renderer unchanged. Playwright 1.65
(newer Chromium), so not strictly comparable with the baseline.

| Map    | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | 734 ms      | 58 ms        | 61 ms        | 0 ms             |
| 12000² | 1990 ms     | 916 ms       | 1109 ms      | 100 ms           |

The 12000² map now shows the single long main-thread task (decoding and downscaling the full
image) that the baseline run did not capture; this is what the Pixi renderer with tiles targets.

## Pixi renderer with tiles (2026-11-28)

Same machine. Both renderers measured in the same session. Fog saving is not yet implemented in
the Pixi renderer.

| Map    | Renderer | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | -------- | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | three    | 871 ms      | 67 ms        | 148 ms       | 0 ms             |
| 12000² | three    | 2335 ms     | 1003 ms      | 1321 ms      | 97 ms            |
| 2048²  | pixi     | 735 ms      | 62 ms        | 110 ms       | –                |
| 12000² | pixi     | 803 ms      | 62 ms        | 62 ms        | –                |

The first Pixi run after uploading the 12000² map happens while the server still generates tiles:
it shows the full image downscaled in a worker (visible after 4.1 s, longest task 123 ms). Later
runs load only the tiles in view.

## Pixi fog editing (2026-11-28)

Same machine. Fog edits are drawn on the GPU and replayed in a worker, which also encodes the PNG.

| Map    | Renderer | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | -------- | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | three    | 1002 ms     | 84 ms        | 207 ms       | 0 ms             |
| 12000² | three    | 2418 ms     | 1154 ms      | 1470 ms      | 105 ms           |
| 2048²  | pixi     | 871 ms      | 85 ms        | 85 ms        | 0 ms             |
| 12000² | pixi     | 1063 ms     | 79 ms        | 133 ms       | 0 ms             |

## Pixi renderer as the default (2026-11-28)

Same machine, with grid, tokens and pings in the Pixi renderer.

| Map    | Renderer | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | -------- | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | three    | 843 ms      | 68 ms        | 68 ms        | 0 ms             |
| 12000² | three    | 1854 ms     | 870 ms       | 1179 ms      | 68 ms            |
| 2048²  | pixi     | 933 ms      | 61 ms        | 61 ms        | 0 ms             |
| 12000² | pixi     | 753 ms      | 62 ms        | 62 ms        | 0 ms             |

## three.js removed (2026-11-28)

Same machine. The Pixi renderer is the only renderer. No main-thread task over 50 ms was recorded.

| Map    | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | 900 ms      | 0 ms         | 0 ms         | 0 ms             |
| 12000² | 689 ms      | 0 ms         | 0 ms         | 0 ms             |

Production JavaScript: 3.41 MB (999 KB gzipped) before, 2.54 MB (760 KB gzipped) after.

## React 18 and react-relay (2026-11-28)

Same machine. The first 12000² run after uploading still shows the full image while tiles are
generated (3.4 s); the median reflects the runs with tiles.

| Map    | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | 710 ms      | 67 ms        | 67 ms        | 0 ms             |
| 12000² | 807 ms      | 69 ms        | 69 ms        | 0 ms             |

## shadcn/ui and React 19 (2026-11-29)

Same machine. From here on the test polls for the visible map every 50 ms instead of
Playwright's default (100, 250, 500, then 1000 ms), so earlier "map visible" values are
coarser. Measured the same way, the commit before this stage (React 18, Chakra) took
875 ms (2048²) and 1125 ms (12000²).

React 19 throttles revealing Suspense content. With the map view behind its own
`React.lazy` boundary, that added about 700 ms to "map visible"; the map view is now
loaded with the DM and player chunks instead.

| Map    | Map visible | Load longest | Load blocked | Fog save longest |
| ------ | ----------- | ------------ | ------------ | ---------------- |
| 2048²  | 793 ms      | 76 ms        | 130 ms       | 0 ms             |
| 12000² | 994 ms      | 88 ms        | 174 ms       | 0 ms             |

Production JavaScript: 2.40 MB (CSS 66 KB).

## Monster search while typing (2026-12-27)

Machine: Windows 11, 14 GB RAM. "Monster search while typing" imports a generated bestiary
of 4500 monsters per edition (stat blocks of 1–3 KB) for both editions, types "ancient red
dragon" into the Compendium search with the given pause between keys, and measures from the
last key until every search sent has been answered and the results show. Each key sends a
search; the server answers them one at a time.

Before, the stat block JSON was stored inline in `compendium_monsters`, so the columns every
search scans (three scans per key: the results and the type and source filter options) were
spread over the whole data. SQLite's default 2 MB page cache cannot hold it, so each search
re-read it from the file and blocked the server, and searches sent while typing queued up.
The stat blocks now live in `compendium_monster_details`.

| Pause between keys | Before  | After |
| ------------------ | ------- | ----- |
| 0 ms               | 1011 ms | 53 ms |
| 60 ms              | 341 ms  | 55 ms |
| 150 ms             | 162 ms  | 66 ms |

On a copy of a real database (5etools data for both editions, 8501 monsters) one search took
about 125 ms before and 16 ms after. In the Docker image with the data directory bind-mounted
from Windows, where every file read crosses into the VM, one key's searches took about 1.9 s
before (10,400 read calls, 43 MB read) and 10 ms after; typing "adult red dragon" showed its
results 21–27 s after the last key before and about 45 ms after.
