import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { Browser, expect, test } from "@playwright/test";
import { findMapByTitle, uniqueTitle } from "./support/api";
import { importCompendiumFolder } from "./support/compendium";
import { assetPath } from "./support/fixture";
import {
  MapSize,
  openDm,
  readMapBrightness,
  shroudAll,
  uploadMapViaLibrary,
} from "./support/map";

/**
 * Measures how the DM area copes with map sizes and how fast the monster search
 * answers while typing. Run with `npm run test:perf` and record notable changes
 * in e2e/PERF.md. Numbers depend on the machine and GPU.
 */

type Sample = {
  mapVisibleMs: number;
  loadLongTasks: Array<number>;
  fogSaveLongTasks: Array<number>;
};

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
  await page.goto("/dm");
  await expect(page.locator("canvas").first()).toBeVisible({
    timeout: 120_000,
  });
  // The empty canvas is black; the map (fogged from earlier runs or not) is not.
  const center = [map.width / 2, map.height / 2] as const;
  await expect
    .poll(() => readMapBrightness(page, map, center), {
      timeout: 120_000,
      intervals: [50],
    })
    .toBeGreaterThan(15);
  const mapVisibleMs = Date.now() - start;
  await page.waitForTimeout(3_000);
  const loadLongTasks = await takeLongTasks();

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

for (const map of maps) {
  test(`DM area with a ${map.name} map`, async ({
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
      samples.push(await measure(browser, baseURL!, id, map));
    }

    const longest = (tasks: Array<number>) => Math.max(0, ...tasks);
    const total = (tasks: Array<number>) => tasks.reduce((a, b) => a + b, 0);
    const result = {
      map: map.name,
      runs: RUNS,
      medianMapVisibleMs: median(samples.map((s) => s.mapVisibleMs)),
      medianLoadLongestTaskMs: median(
        samples.map((s) => longest(s.loadLongTasks)),
      ),
      medianLoadBlockedMs: median(samples.map((s) => total(s.loadLongTasks))),
      medianFogSaveLongestTaskMs: median(
        samples.map((s) => longest(s.fogSaveLongTasks)),
      ),
      samples,
    };
    console.log(`PERF ${JSON.stringify(result)}`);
    await testInfo.attach("perf.json", {
      body: JSON.stringify(result, null, 2),
      contentType: "application/json",
    });
  });
}

const AGES = ["Wyrmling", "Young", "Adult", "Ancient", "Elder", "Greater"];
const COLORS = ["Red", "Blue", "Green", "Black", "White", "Brass", "Bronze"];
const CREATURES = ["Dragon", "Drake", "Wyvern", "Hydra", "Naga", "Serpent"];
const MONSTER_COUNT = 4500;
const SEARCH = "ancient red dragon";

/**
 * A bestiary folder of one edition about the size of 5etools: thousands of
 * monsters whose stat blocks are 1 to 3 KB, small enough to be stored inline in
 * SQLite pages. The attack tag decides the edition.
 */
const writeLargeBestiary = (attackTag: "{@atk mw}" | "{@atkr m}") => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dr-perf-bestiary-"));
  const monster = (index: number) => {
    const base = `${AGES[index % AGES.length]} ${
      COLORS[Math.floor(index / AGES.length) % COLORS.length]
    } ${
      CREATURES[
        Math.floor(index / (AGES.length * COLORS.length)) % CREATURES.length
      ]
    }`;
    const variant = Math.floor(
      index / (AGES.length * COLORS.length * CREATURES.length),
    );
    return {
      name: variant === 0 ? base : `${base} ${variant}`,
      source: "PERF",
      size: ["H"],
      type: "dragon",
      alignment: ["C", "E"],
      ac: [19],
      hp: { average: 256, formula: "19d12 + 133" },
      speed: { walk: 40, fly: 80 },
      str: 27,
      dex: 10,
      con: 25,
      int: 16,
      wis: 13,
      cha: 21,
      passive: 23,
      cr: String((index % 30) + 1),
      action: [
        {
          name: "Multiattack",
          entries: [
            `${attackTag} {@hit 9} to hit, reach 10 ft. `.repeat(
              20 + (index % 40),
            ),
          ],
        },
      ],
    };
  };
  fs.mkdirpSync(path.join(folder, "bestiary"));
  fs.writeJsonSync(path.join(folder, "bestiary", "bestiary-perf.json"), {
    monster: Array.from({ length: MONSTER_COUNT }, (_, index) =>
      monster(index),
    ),
  });
  return folder;
};

test("monster search while typing", async ({ page }, testInfo) => {
  const folders = {
    "5e (2014)": writeLargeBestiary("{@atk mw}"),
    "5.5e (2024)": writeLargeBestiary("{@atkr m}"),
  };
  try {
    const searches = new Map<
      number,
      { name: string | null; received: number | null }
    >();
    page.on("websocket", (socket) => {
      const parse = (payload: string | Buffer) => {
        const match = /^\d+(\[.*)$/s.exec(payload.toString());
        return match ? JSON.parse(match[1]) : null;
      };
      socket.on("framesent", ({ payload }) => {
        const message = parse(payload);
        if (
          message?.[0] === "@graphql/execute" &&
          message[1].operationName === "monsterSearchQuery"
        ) {
          searches.set(message[1].id, {
            name: message[1].variables.filter?.name ?? null,
            received: null,
          });
        }
      });
      socket.on("framereceived", ({ payload }) => {
        const message = parse(payload);
        const search =
          message?.[0] === "@graphql/result" && searches.get(message[1].id);
        if (search && search.received === null) {
          search.received = Date.now();
        }
      });
    });
    await openDm(page);
    await page.getByText("Compendium", { exact: true }).click();
    const compendium = page.getByRole("dialog", { name: "Compendium" });
    for (const [edition, folder] of Object.entries(folders)) {
      await importCompendiumFolder(
        page,
        compendium,
        edition as keyof typeof folders,
        folder,
      );
    }
    await compendium.getByRole("tab", { name: "Monsters" }).click();

    const input = compendium.getByLabel("Search monsters");
    const firstResult = compendium
      .getByRole("list", { name: "Monsters" })
      .getByRole("listitem")
      .first();
    const isAnswered = () =>
      [...searches.values()].every((search) => search.received !== null);
    const isSearchAnswered = () =>
      isAnswered() &&
      [...searches.values()].some((search) => search.name === SEARCH);

    const settleTime = async (delayMs: number) => {
      await input.fill("");
      await page.waitForTimeout(300);
      await expect.poll(isAnswered, { timeout: 120_000 }).toBe(true);
      searches.clear();
      await input.click();
      let lastKey = 0;
      for (const [index, character] of [...SEARCH].entries()) {
        if (index > 0) {
          await page.waitForTimeout(delayMs);
        }
        lastKey = Date.now();
        await page.keyboard.type(character);
      }
      await expect
        .poll(isSearchAnswered, { timeout: 120_000, intervals: [10] })
        .toBe(true);
      await expect(firstResult).toContainText("Ancient Red Dragon");
      return Date.now() - lastKey;
    };

    const result: Record<string, unknown> = {
      monstersPerEdition: MONSTER_COUNT,
      search: SEARCH,
      runs: RUNS,
    };
    for (const delayMs of [0, 60, 150]) {
      const samples: Array<number> = [];
      for (let run = 0; run < RUNS; run++) {
        samples.push(await settleTime(delayMs));
      }
      result[`medianSettleMs_${delayMs}msPerKey`] = median(samples);
    }
    console.log(`PERF ${JSON.stringify(result)}`);
    await testInfo.attach("perf.json", {
      body: JSON.stringify(result, null, 2),
      contentType: "application/json",
    });
  } finally {
    for (const folder of Object.values(folders)) {
      fs.removeSync(folder);
    }
  }
});
