import { expect, Page, test } from "@playwright/test";
import { PNG } from "pngjs";
import { setActiveMap } from "./support/api";
import { mapA } from "./support/fixture";
import { openDmMap, openPlayerMap } from "./support/map";

/** The view is sampled on a grid of (GRID - 1)² patches of PATCH² pixels. */
const GRID = 10;
const PATCH = 11;
const CENTER = 40;

const samplePoints = async (page: Page) => {
  const box = (await page.locator("canvas").first().boundingBox())!;
  const points: Array<[number, number]> = [];
  for (let x = 1; x < GRID; x++) {
    for (let y = 1; y < GRID; y++) {
      points.push([
        Math.round(box.x + (box.width * x) / GRID),
        Math.round(box.y + (box.height * y) / GRID),
      ]);
    }
  }
  return points;
};

/** Averages patches, so resampling differences on thin lines do not count as movement. */
const readPatchBrightness = async (
  page: Page,
  points: ReadonlyArray<[number, number]>,
) => {
  const png = PNG.sync.read(await page.screenshot());
  const radius = (PATCH - 1) / 2;
  return points.map(([x, y]) => {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const offset = ((y + dy) * png.width + x + dx) * 4;
        sum += png.data[offset] + png.data[offset + 1] + png.data[offset + 2];
      }
    }
    return sum / 3 / PATCH ** 2;
  });
};

const changedPoints = (
  before: ReadonlyArray<number>,
  after: ReadonlyArray<number>,
) =>
  before.filter((value, index) => Math.abs(value - after[index]) > 15).length;

const viewTracker = async (page: Page) => {
  // Chat messages, such as players connecting, would change the samples.
  await page.getByRole("button", { name: "Hide chat" }).click();
  const points = await samplePoints(page);
  const view = () => readPatchBrightness(page, points);
  await page.mouse.move(...points[CENTER]);
  let initial = await view();
  await expect
    .poll(
      async () => {
        const next = await view();
        const isRendered =
          initial.some((value) => value > 100) &&
          changedPoints(initial, next) === 0;
        initial = next;
        return isRendered;
      },
      { message: "the map is rendered", intervals: [500] },
    )
    .toBe(true);
  return {
    expectMoved: async (message: string) =>
      expect
        .poll(async () => changedPoints(initial, await view()), { message })
        .toBeGreaterThan(3),
    expectInitial: async (message: string) =>
      expect
        .poll(async () => changedPoints(initial, await view()), { message })
        .toBe(0),
    points,
  };
};

const holdKey = async (page: Page, key: string) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(400);
  await page.keyboard.up(key);
};

test("the DM pans with WASD and Space, and zooms with Ctrl", async ({
  page,
}) => {
  await openDmMap(page, mapA.id);
  const view = await viewTracker(page);

  await holdKey(page, "d");
  await view.expectMoved("D pans the map");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");

  await holdKey(page, "ArrowUp");
  await view.expectMoved("arrow keys pan the map");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");

  await page.keyboard.press("Control+=");
  await page.keyboard.press("Control+=");
  await view.expectMoved("Ctrl++ zooms in");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");

  await page.keyboard.press("Control+-");
  await page.keyboard.press("Control+-");
  await view.expectMoved("Ctrl+- zooms out");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");

  // Holding Space drags the map instead of using the brush.
  const fogSaves: Array<string> = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/fog")) {
      fogSaves.push(request.url());
    }
  });
  await page.keyboard.press("b");
  const [from, to] = [view.points[CENTER], view.points[CENTER + 18]];
  await page.mouse.move(...from);
  await page.keyboard.down("Space");
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  await view.expectMoved("Space and drag pans the map");
  await page.keyboard.press("Control+0");
  await view.expectInitial("the brush did not paint");
  expect(fogSaves).toEqual([]);
});

test("players pan and zoom with the keyboard", async ({ page, request }) => {
  await setActiveMap(request, mapA.id);
  await openPlayerMap(page);
  const view = await viewTracker(page);

  await holdKey(page, "s");
  await view.expectMoved("S pans the map");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");

  await page.keyboard.press("Control+=");
  await view.expectMoved("Ctrl++ zooms in");
  await page.keyboard.press("Control+0");
  await view.expectInitial("Ctrl+0 fits the map");
});
