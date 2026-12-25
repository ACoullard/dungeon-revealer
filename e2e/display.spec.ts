import * as fs from "fs";
import { Browser, expect, Page, test } from "@playwright/test";
import { PNG } from "pngjs";
import { setActiveMap, uniqueTitle } from "./support/api";
import { mapA, mapB } from "./support/fixture";
import { openDm, openDmMap, uploadMapViaLibrary } from "./support/map";
import { PC_PASSWORD, PROTECTED_SERVER_URL } from "./support/servers";

type Rect = { x: number; y: number; width: number; height: number };
type Point = readonly [number, number];

/**
 * A map whose pixels encode their position: red is x and green is y. Small
 * enough that the DM's maximum zoom (8×) still keeps 1 image pixel precision.
 */
const GRADIENT_SIZE = 256;
/** Image pixels; rendering interpolates and screenshots round. */
const TOLERANCE = 3;

const writeGradientMap = (filePath: string) => {
  const png = new PNG({ width: GRADIENT_SIZE, height: GRADIENT_SIZE });
  for (let y = 0; y < GRADIENT_SIZE; y++) {
    for (let x = 0; x < GRADIENT_SIZE; x++) {
      const offset = (y * GRADIENT_SIZE + x) * 4;
      png.data[offset] = x;
      png.data[offset + 1] = y;
      png.data[offset + 2] = 0;
      png.data[offset + 3] = 255;
    }
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
};

const showViewButton = (page: Page) =>
  page.getByRole("button", { name: /^To Display/ });

/** Fits `y = offset + slope * x` by least squares. */
const fitLine = (samples: ReadonlyArray<Point>) => {
  const n = samples.length;
  const meanX = samples.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = samples.reduce((sum, [, y]) => sum + y, 0) / n;
  const covariance = samples.reduce(
    (sum, [x, y]) => sum + (x - meanX) * (y - meanY),
    0,
  );
  const variance = samples.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0);
  const slope = covariance / variance;
  return { offset: meanY - slope * meanX, slope };
};

/** Fractions of the canvas to sample, clear of overlays. */
type Region = { left: number; top: number; right: number; bottom: number };

/**
 * The area of the map the canvas shows, fitted to the image positions decoded
 * from a grid of pixels in `region` and extrapolated to the canvas edges.
 */
const readVisibleArea = async (page: Page, region: Region): Promise<Rect> => {
  const box = await page.locator("canvas").first().boundingBox();
  if (!box) throw new Error("Map canvas is not rendered.");
  const png = PNG.sync.read(await page.screenshot());
  const xSamples: Array<Point> = [];
  const ySamples: Array<Point> = [];
  const steps = 16;
  for (let row = 0; row <= steps; row++) {
    for (let column = 0; column <= steps; column++) {
      const x = Math.floor(
        box.x +
          box.width *
            (region.left + ((region.right - region.left) * column) / steps),
      );
      const y = Math.floor(
        box.y +
          box.height *
            (region.top + ((region.bottom - region.top) * row) / steps),
      );
      const offset = (y * png.width + x) * 4;
      // Only map pixels: overlays such as toasts and outlines contain blue.
      if (png.data[offset + 2] > 8) {
        continue;
      }
      // Pixel and texel centers are half a pixel in.
      xSamples.push([x + 0.5 - box.x, png.data[offset] + 0.5]);
      ySamples.push([y + 0.5 - box.y, png.data[offset + 1] + 0.5]);
    }
  }
  const horizontal = fitLine(xSamples);
  const vertical = fitLine(ySamples);
  return {
    x: horizontal.offset,
    y: vertical.offset,
    width: box.width * horizontal.slope,
    height: box.height * vertical.slope,
  };
};

const readDisplayArea = (display: Page) =>
  readVisibleArea(display, { left: 0, top: 0, right: 0.999, bottom: 0.999 });

const fitAspect = (area: Rect, aspectRatio: number): Rect => {
  const width = Math.min(area.width, area.height * aspectRatio);
  const height = width / aspectRatio;
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
};

const describeMismatch = (actual: Rect, expected: Rect) => {
  const mismatches = (["x", "y", "width", "height"] as const).filter(
    (key) => Math.abs(actual[key] - expected[key]) > TOLERANCE,
  );
  return mismatches.length === 0
    ? "matches"
    : `shows ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`;
};

/** Whether a light blue outline pixel lies within a few pixels of a point. */
const hasOutlineNear = async (page: Page, [x, y]: Point) => {
  const png = PNG.sync.read(await page.screenshot());
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const offset = (Math.round(y + dy) * png.width + Math.round(x + dx)) * 4;
      if (png.data[offset + 2] > 150 && png.data[offset + 1] > 120) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Page positions on each edge of an image area on the DM's canvas, off center
 * so they miss the toolbars centered at the bottom.
 */
const outlineEdgePoints = async (
  dm: Page,
  dmArea: Rect,
  outline: Rect,
): Promise<Array<Point>> => {
  const box = (await dm.locator("canvas").first().boundingBox())!;
  const toPage = ([x, y]: Point): Point => [
    box.x + ((x - dmArea.x) / dmArea.width) * box.width,
    box.y + ((y - dmArea.y) / dmArea.height) * box.height,
  ];
  const centerX = outline.x + outline.width * 0.25;
  const centerY = outline.y + outline.height * 0.35;
  return [
    toPage([outline.x, centerY]),
    toPage([outline.x + outline.width, centerY]),
    toPage([centerX, outline.y]),
    toPage([centerX, outline.y + outline.height]),
  ];
};

/** The edges of the outline that lie inside the DM's canvas. */
const visibleEdges = async (dm: Page, edges: ReadonlyArray<Point>) => {
  const box = (await dm.locator("canvas").first().boundingBox())!;
  return edges.filter(
    ([x, y]) =>
      x > box.x + 6 &&
      x < box.x + box.width - 6 &&
      y > box.y + 6 &&
      y < box.y + box.height - 6,
  );
};

const openDisplay = async (
  browser: Browser,
  viewport: { width: number; height: number },
) => {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto("/display");
  await expect(page.locator("canvas").first()).toBeVisible();
  return page;
};

/** Uploads the gradient map, makes it live, and zooms the DM in to its maximum. */
const setUpGradientMap = async (dm: Page, filePath: string) => {
  writeGradientMap(filePath);
  // The chat would cover part of the map.
  await dm.addInitScript(() =>
    window.localStorage.setItem("chat.state", "hidden"),
  );
  await openDm(dm);
  await uploadMapViaLibrary(dm, filePath, uniqueTitle("display"));
  await dm.keyboard.press("Control+s");
  await expect(showViewButton(dm)).toBeEnabled();
  await dm.locator("canvas").first().hover();
  for (let step = 0; step < 15; step++) {
    await dm.keyboard.press("Control+=");
    await dm.waitForTimeout(220);
  }
  // Pans a little, so the view is off center.
  await dm.keyboard.down("d");
  await dm.waitForTimeout(80);
  await dm.keyboard.up("d");
  await expect(dm.locator("[data-sonner-toast]")).toHaveCount(0);
};

/** The DM's canvas without the toolbars on the left and at the bottom. */
const DM_REGION: Region = { left: 0.08, top: 0.05, right: 0.97, bottom: 0.85 };

test("displays show the DM's view cropped to their aspect ratio, outlined for the DM", async ({
  page: dm,
  browser,
}, testInfo) => {
  await setUpGradientMap(dm, testInfo.outputPath("gradient.png"));
  const dmArea = await readVisibleArea(dm, DM_REGION);
  // The DM is zoomed in to 8×; checks the view is inside the map.
  expect(dmArea.x).toBeGreaterThan(0);
  expect(dmArea.x + dmArea.width).toBeLessThan(GRADIENT_SIZE);

  const displays = await Promise.all([
    openDisplay(browser, { width: 1200, height: 400 }),
    openDisplay(browser, { width: 500, height: 900 }),
    // Larger than the DM's screen: it zooms in further than the DM can.
    openDisplay(browser, { width: 1920, height: 1080 }),
  ]);

  await showViewButton(dm).click();

  for (const display of displays) {
    const { width, height } = display.viewportSize()!;
    const expected = fitAspect(dmArea, width / height);
    await expect
      .poll(
        async () => describeMismatch(await readDisplayArea(display), expected),
        {
          message: `the ${width}×${height} display shows the DM's view cropped to its aspect ratio`,
        },
      )
      .toBe("matches");
    const shown = await readDisplayArea(display);
    expect(shown.x).toBeGreaterThanOrEqual(dmArea.x - TOLERANCE);
    expect(shown.y).toBeGreaterThanOrEqual(dmArea.y - TOLERANCE);
    expect(shown.x + shown.width).toBeLessThanOrEqual(
      dmArea.x + dmArea.width + TOLERANCE,
    );
    expect(shown.y + shown.height).toBeLessThanOrEqual(
      dmArea.y + dmArea.height + TOLERANCE,
    );

    const edges = await visibleEdges(
      dm,
      await outlineEdgePoints(dm, dmArea, expected),
    );
    expect(edges.length, "two edges are inside the DM's screen").toBe(2);
    for (const edge of edges) {
      await expect
        .poll(() => hasOutlineNear(dm, edge), {
          message: `the DM sees the outline of the ${width}×${height} display`,
        })
        .toBe(true);
    }
  }

  // Resizing a display moves its outline.
  const [wide, portrait] = displays;
  const portraitEdges = await visibleEdges(
    dm,
    await outlineEdgePoints(dm, dmArea, fitAspect(dmArea, 500 / 900)),
  );
  await portrait.setViewportSize({ width: 900, height: 900 });
  const squareEdges = await visibleEdges(
    dm,
    await outlineEdgePoints(dm, dmArea, fitAspect(dmArea, 1)),
  );
  for (const edge of squareEdges) {
    await expect
      .poll(() => hasOutlineNear(dm, edge), {
        message: "the outline follows the resized display",
      })
      .toBe(true);
  }
  await portrait.context().close();
  for (const edge of [...portraitEdges, ...squareEdges]) {
    await expect
      .poll(() => hasOutlineNear(dm, edge), {
        message: "a closed display has no outline",
      })
      .toBe(false);
  }

  // Displays cannot be moved by hand.
  const before = await readDisplayArea(wide);
  const { width, height } = wide.viewportSize()!;
  await wide.mouse.move(width / 2, height / 2);
  await wide.mouse.down();
  await wide.mouse.move(width / 2 - 200, height / 2 - 100, { steps: 8 });
  await wide.mouse.up();
  await wide.mouse.wheel(0, -500);
  await wide.keyboard.down("d");
  await wide.waitForTimeout(300);
  await wide.keyboard.up("d");
  await wide.keyboard.press("Control+=");
  await wide.waitForTimeout(500);
  expect(describeMismatch(await readDisplayArea(wide), before)).toBe("matches");
  await expect(wide.getByRole("toolbar")).toHaveCount(0);
  await expect(wide.getByRole("button")).toHaveCount(0);
});

test("a display keeps the last view when it reloads, and opens next to the DM's tab", async ({
  page: dm,
}, testInfo) => {
  await setUpGradientMap(dm, testInfo.outputPath("gradient.png"));
  const dmArea = await readVisibleArea(dm, DM_REGION);
  await dm.keyboard.press("g");

  // A display in the DM's browser, e.g. on a second monitor.
  const display = await dm.context().newPage();
  await display.setViewportSize({ width: 800, height: 800 });
  await display.goto("/display");
  await expect(display.locator("canvas").first()).toBeVisible();
  await display.bringToFront();
  await expect
    .poll(async () =>
      describeMismatch(await readDisplayArea(display), fitAspect(dmArea, 1)),
    )
    .toBe("matches");

  await dm.bringToFront();
  await display.reload();
  await expect(display.locator("canvas").first()).toBeVisible();
  await expect
    .poll(async () =>
      describeMismatch(await readDisplayArea(display), fitAspect(dmArea, 1)),
    )
    .toBe("matches");
  // Neither tab disconnected the other.
  await expect(dm.getByText("disconnected", { exact: true })).toHaveCount(0);
  await expect(display.getByText("disconnected", { exact: true })).toHaveCount(
    0,
  );
  await expect(showViewButton(dm)).toBeEnabled();
});

test("only the live map can be shown on displays", async ({
  page,
  request,
}) => {
  await setActiveMap(request, mapA.id);
  await openDmMap(page, mapB.id);
  await expect(showViewButton(page)).toBeDisabled();
  await page.locator("canvas").first().hover();
  await page.keyboard.press("g");
  await expect(page.getByText("No display is connected")).toHaveCount(0);
});

test.describe("with passwords", () => {
  test.use({ baseURL: PROTECTED_SERVER_URL });

  test("displays need the player password", async ({ page }) => {
    await page.goto("/display");
    await page.getByLabel("Player Password").fill(PC_PASSWORD);
    await page.getByRole("button", { name: "Log In" }).click();
    await expect(page.locator("canvas").first()).toBeVisible();
  });
});
