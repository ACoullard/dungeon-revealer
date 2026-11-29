import { expect, test } from "@playwright/test";
import { setActiveMap } from "./support/api";
import { mapA, mapB, tokens } from "./support/fixture";
import {
  BRIGHT,
  DM_FOG,
  PLAYER_FOG_MAX,
  clickOnMap,
  expectMapBrightness,
  imageToScreen,
  loadMapViaLibrary,
  openDmMap,
  openPlayerMap,
  readPixels,
} from "./support/map";

test.describe("data created by 1.17.1", () => {
  test.beforeEach(async ({ request }) => {
    await setActiveMap(request, mapA.id);
  });

  test("players see only the revealed part of the active map", async ({
    page,
  }) => {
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
    const [goblin, hidden] = await readPixels(page, [
      await imageToScreen(page, mapA, below(tokens.goblin.center)),
      await imageToScreen(page, mapA, below(tokens.hidden.center)),
    ]);
    expect(goblin[1], "goblin token is green").toBeGreaterThan(goblin[0] + 20);
    expect(
      hidden[0],
      "hidden token is not drawn; the room floor shows through",
    ).toBeGreaterThan(BRIGHT);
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

  test("the DM sees the id, but no color or notes, of a token with an image", async ({
    page,
  }) => {
    await openDmMap(page, mapA.id);
    await expectMapBrightness(
      page,
      mapA,
      mapA.revealedPoint,
      { min: BRIGHT },
      "map is rendered",
    );
    const panel = page.getByRole("region", { name: "Token Properties" });

    await clickOnMap(page, mapA, tokens.orc.center);
    await expect(panel.getByText("a66c13", { exact: true })).toBeVisible();
    await expect(panel.getByLabel("Color", { exact: true })).toBeHidden();
    await expect(panel.getByLabel("DM notes")).toHaveValue("");

    await clickOnMap(page, mapA, tokens.goblin.center);
    await expect(panel.getByText("a98aa9", { exact: true })).toBeVisible();
    await expect(panel.getByLabel("Color", { exact: true })).toBeVisible();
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
});
