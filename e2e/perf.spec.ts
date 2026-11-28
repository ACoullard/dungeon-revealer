import { Browser, expect, test } from "@playwright/test";
import { findMapByTitle, uniqueTitle } from "./support/api";
import { assetPath } from "./support/fixture";
import {
  MapSize,
  openDm,
  readMapBrightness,
  shroudAll,
  uploadMapViaLibrary,
} from "./support/map";

/**
 * Measures how the DM area copes with map sizes. Run with `npm run test:perf` and
 * record notable changes in e2e/PERF.md. Numbers depend on the machine and GPU.
 */

type Sample = {
  mapVisibleMs: number;
  loadLongTasks: Array<number>;
  fogSaveLongTasks: Array<number> | null;
};

type Renderer = "three" | "pixi";

const maps: Array<MapSize & { name: string; file: string }> = [
  { name: "2048²", file: "map-small-2048.png", width: 2048, height: 2048 },
  { name: "12000²", file: "map-large-12000.png", width: 12000, height: 12000 },
];

const RUNS = 3;

const median = (values: Array<number>) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

const measure = async (
  browser: Browser,
  baseURL: string,
  mapId: string,
  map: MapSize,
  renderer: Renderer,
): Promise<Sample> => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await page.addInitScript((id) => {
    window.localStorage.setItem("loadedMapId", JSON.stringify(id));
    const longTasks: Array<number> = [];
    (window as any).__longTasks = longTasks;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks.push(Math.round(entry.duration));
      }
    }).observe({ type: "longtask", buffered: true });
  }, mapId);
  const takeLongTasks = () =>
    page.evaluate(() => (window as any).__longTasks.splice(0) as number[]);

  const start = Date.now();
  await page.goto(`/dm?renderer=${renderer}`);
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 120_000,
  });
  // The empty canvas is black; the map (fogged from earlier runs or not) is not.
  const center = [map.width / 2, map.height / 2] as const;
  await expect
    .poll(() => readMapBrightness(page, map, center), { timeout: 120_000 })
    .toBeGreaterThan(15);
  const mapVisibleMs = Date.now() - start;
  await page.waitForTimeout(3_000);
  const loadLongTasks = await takeLongTasks();

  // The Pixi renderer cannot edit fog yet.
  if (renderer === "pixi") {
    await context.close();
    return { mapVisibleMs, loadLongTasks, fogSaveLongTasks: null };
  }

  const fogSaved = page.waitForResponse(
    (response) =>
      /\/api\/map\/[^/]+\/fog$/.test(response.url()) &&
      response.request().method() === "POST",
    { timeout: 120_000 },
  );
  await shroudAll(page);
  await fogSaved;
  await page.waitForTimeout(1_000);
  const fogSaveLongTasks = await takeLongTasks();

  await context.close();
  return { mapVisibleMs, loadLongTasks, fogSaveLongTasks };
};

for (const renderer of ["three", "pixi"] as const)
  for (const map of maps) {
    test(`DM area with a ${map.name} map (${renderer})`, async ({
      page,
      browser,
      request,
      baseURL,
    }, testInfo) => {
      const title = uniqueTitle(`perf-${map.width}`);
      await openDm(page);
      await uploadMapViaLibrary(page, assetPath(map.file), title);
      const { id } = await findMapByTitle(request, title);

      const samples: Array<Sample> = [];
      for (let run = 0; run < RUNS; run++) {
        samples.push(await measure(browser, baseURL!, id, map, renderer));
      }

      const longest = (tasks: Array<number>) => Math.max(0, ...tasks);
      const total = (tasks: Array<number>) => tasks.reduce((a, b) => a + b, 0);
      const result = {
        map: map.name,
        renderer,
        runs: RUNS,
        medianMapVisibleMs: median(samples.map((s) => s.mapVisibleMs)),
        medianLoadLongestTaskMs: median(
          samples.map((s) => longest(s.loadLongTasks)),
        ),
        medianLoadBlockedMs: median(samples.map((s) => total(s.loadLongTasks))),
        medianFogSaveLongestTaskMs:
          renderer === "pixi"
            ? null
            : median(samples.map((s) => longest(s.fogSaveLongTasks ?? []))),
        samples,
      };
      console.log(`PERF ${JSON.stringify(result)}`);
      await testInfo.attach("perf.json", {
        body: JSON.stringify(result, null, 2),
        contentType: "application/json",
      });
    });
  }
