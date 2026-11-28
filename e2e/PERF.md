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
