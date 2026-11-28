import { expect, test } from "@playwright/test";
import { setActiveMap } from "./support/api";
import { mapA, mapB } from "./support/fixture";
import {
  BRIGHT,
  DM_FOG,
  PLAYER_FOG_MAX,
  expectMapBrightness,
  loadMapViaLibrary,
  openDmMap,
  openPlayerMap,
} from "./support/map";
import { selectRenderer } from "./support/renderer";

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
    const canvas = page.locator("canvas").first();
    // Wait until all tiles in view are shown.
    let before = await canvas.screenshot();
    await expect
      .poll(async () => {
        const current = await canvas.screenshot();
        const isStable = Buffer.compare(before, current) === 0;
        before = current;
        return isStable;
      })
      .toBe(true);
    await page.getByRole("button", { name: "Zoom In" }).click();
    await expect
      .poll(async () => Buffer.compare(before, await canvas.screenshot()))
      .not.toBe(0);
    await page.getByRole("button", { name: "Center Map" }).click();
    await expect
      .poll(async () => Buffer.compare(before, await canvas.screenshot()), {
        message: "centering restores the initial view",
      })
      .toBe(0);
  });
});
