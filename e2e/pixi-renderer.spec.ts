import { expect, Page, test } from "@playwright/test";
import { PNG } from "pngjs";
import { setActiveMap } from "./support/api";
import { mapA, mapB, tokens } from "./support/fixture";
import {
  BRIGHT,
  DM_FOG,
  PLAYER_FOG_MAX,
  expectMapBrightness,
  imageToScreen,
  loadMapViaLibrary,
  openDmMap,
  openPlayerMap,
  readPixels,
  selectDmTool,
  clickOnMap,
} from "./support/map";
import { selectRenderer } from "./support/renderer";

const shareOfChangedPixels = (a: Buffer, b: Buffer) => {
  const first = PNG.sync.read(a);
  const second = PNG.sync.read(b);
  let changed = 0;
  for (let offset = 0; offset < first.data.length; offset += 4) {
    const difference =
      Math.abs(first.data[offset] - second.data[offset]) +
      Math.abs(first.data[offset + 1] - second.data[offset + 1]) +
      Math.abs(first.data[offset + 2] - second.data[offset + 2]);
    if (difference > 30) {
      changed++;
    }
  }
  return changed / (first.width * first.height);
};

/** Expects the expanding red ring of a mark around the point. */
const expectMarkAt = async (page: Page, point: readonly [number, number]) => {
  const [x, y] = await imageToScreen(page, mapA, point);
  const strip = Array.from(
    { length: 41 },
    (_, index) => [x - 60 + index * 3, y] as const,
  );
  await expect
    .poll(
      async () =>
        (await readPixels(page, strip)).filter(
          ([red, green]) => red > 180 && green < 90,
        ).length,
      { message: "a red ring appears", intervals: [100] },
    )
    .toBeGreaterThan(0);
};

test.describe("Pixi renderer", () => {
  test.beforeEach(async ({ page, request }) => {
    await setActiveMap(request, mapA.id);
    await selectRenderer(page, "pixi");
  });

  test("players see only the revealed part of the active map", async ({
    page,
  }) => {
    const tileRequest = page.waitForRequest(/\/api\/map\/[^/]+\/tiles\//);
    await openPlayerMap(page);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "revealed area is visible",
    );
    await expectMapBrightness(
      page,
      mapA,
      mapA.fogPoint,
      { max: PLAYER_FOG_MAX },
      "fogged area is black",
    );
    await tileRequest;
  });

  test("players see visible tokens but not hidden ones", async ({ page }) => {
    await openPlayerMap(page);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );
    // Sample below the token center to avoid the label text.
    const below = ([x, y]: readonly [number, number]) => [x, y + 60] as const;
    await expect
      .poll(
        async () => {
          const [goblin] = await readPixels(page, [
            await imageToScreen(page, mapA, below(tokens.goblin.center)),
          ]);
          return goblin[1] - goblin[0];
        },
        { message: "goblin token is green" },
      )
      .toBeGreaterThan(20);
    const [hidden] = await readPixels(page, [
      await imageToScreen(page, mapA, below(tokens.hidden.center)),
    ]);
    expect(
      hidden[0],
      "hidden token is not drawn; the room floor shows through",
    ).toBeGreaterThan(BRIGHT);
  });

  test("players see the grid", async ({ page }) => {
    await openPlayerMap(page);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );
    // A strip across the grid line at x = 400 in the revealed room, above the goblin token.
    const strip = await readPixels(
      page,
      await Promise.all(
        [390, 393, 396, 398, 399, 400, 401, 402, 404, 407, 410].map((x) =>
          imageToScreen(page, mapA, [x, 250]),
        ),
      ),
    );
    // The floor is beige; the grid line is translucent red.
    const redness = strip.map(([red, green]) => red - green);
    expect(Math.max(...redness), "the grid line is red").toBeGreaterThan(60);
  });

  test("players see marks made by the DM", async ({ page, browser }) => {
    const player = await browser.newPage();
    await selectRenderer(player, "pixi");
    await openPlayerMap(player);
    await expectMapBrightness(
      player,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );

    await openDmMap(page, mapA.id);
    await selectDmTool(page, "Mark");
    await clickOnMap(page, mapA, [450, 300]);

    await expectMarkAt(player, [450, 300]);
    await player.close();
  });

  test("players mark the map by holding it", async ({ page }) => {
    await openPlayerMap(page);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );
    await page.mouse.move(...(await imageToScreen(page, mapA, [450, 300])));
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.up();
    await expectMarkAt(page, [450, 300]);
  });

  test("the DM sees fog as a translucent overlay", async ({ page }) => {
    await openDmMap(page, mapA.id);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "revealed area is bright",
    );
    await expectMapBrightness(
      page,
      mapA,
      mapA.fogPoint,
      DM_FOG,
      "fogged area is dimmed",
    );
  });

  test("the DM switching maps shows the other map's fog", async ({ page }) => {
    await openDmMap(page, mapA.id);
    await expectMapBrightness(
      page,
      mapA,
      mapA.fogPoint,
      DM_FOG,
      "map A fog is shown",
    );
    await loadMapViaLibrary(page, mapB.title);
    await expectMapBrightness(
      page,
      mapB,
      mapB.revealedPoint,
      { min: BRIGHT },
      "map B revealed area is bright",
    );
    await expectMapBrightness(
      page,
      mapB,
      mapB.fogPoint,
      DM_FOG,
      "map B fogged area is dimmed",
    );
  });

  test("the zoom controls change the view", async ({ page }) => {
    await openPlayerMap(page);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );
    // The revealed room; the chat panel, which changes, covers other parts of the canvas.
    const [left, top] = await imageToScreen(page, mapA, [126, 222]);
    const [right, bottom] = await imageToScreen(page, mapA, [799, 662]);
    const capture = () =>
      page.screenshot({
        clip: { x: left, y: top, width: right - left, height: bottom - top },
      });
    // Wait until the tiles in view are loaded.
    let before = await capture();
    await expect
      .poll(async () => {
        const current = await capture();
        const isStable = Buffer.compare(before, current) === 0;
        before = current;
        return isStable;
      })
      .toBe(true);
    const changedShare = async () =>
      shareOfChangedPixels(before, await capture());

    await page.getByRole("button", { name: "Zoom In" }).click();
    await expect.poll(changedShare).toBeGreaterThan(0.03);
    await page.getByRole("button", { name: "Center Map" }).click();
    await expect
      .poll(changedShare, { message: "centering restores the initial view" })
      .toBeLessThan(0.01);
  });
});
