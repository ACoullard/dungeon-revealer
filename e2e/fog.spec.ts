import { expect, test } from "@playwright/test";
import {
  findMapByTitle,
  getActiveMap,
  setActiveMap,
  uniqueTitle,
} from "./support/api";
import { mapA, mapB, uploadMapImage as image } from "./support/fixture";
import {
  BRIGHT,
  DM_FOG,
  PLAYER_FOG_MAX,
  dragOnMap,
  expectMapBrightness,
  loadMapViaLibrary,
  openDm,
  openDmMap,
  openPlayerMap,
  selectDmTool,
  shroudAll,
  uploadMapViaLibrary,
} from "./support/map";
import { renderers, selectRenderer } from "./support/renderer";

for (const renderer of renderers) {
  test.describe(`${renderer} renderer`, () => {
    test.beforeEach(async ({ page }) => {
      await selectRenderer(page, renderer);
    });

    test("the DM reveals an area and players see it after sending", async ({
      page,
      browser,
      request,
    }) => {
      const title = uniqueTitle("fog-send");
      await openDm(page);
      await uploadMapViaLibrary(page, image.filePath, title);
      await expectMapBrightness(
        page,
        image,
        image.lowerRoomPoint,
        { min: BRIGHT },
        "a new map has no fog",
      );

      await shroudAll(page);
      await expectMapBrightness(
        page,
        image,
        image.lowerRoomPoint,
        DM_FOG,
        "shroud all covers the map",
      );

      await selectDmTool(page, "Area");
      await dragOnMap(page, image, [200, 200], [700, 560]);
      await expectMapBrightness(
        page,
        image,
        image.upperRoomPoint,
        { min: BRIGHT },
        "the selected area is revealed",
      );
      await expectMapBrightness(
        page,
        image,
        image.lowerRoomPoint,
        DM_FOG,
        "the rest stays fogged",
      );

      await page.keyboard.press("Control+s");
      await expect
        .poll(async () => (await getActiveMap(request))?.title)
        .toBe(title);

      const player = await browser.newPage();
      await selectRenderer(player, renderer);
      await openPlayerMap(player);
      await expectMapBrightness(
        player,
        image,
        image.upperRoomPoint,
        { min: BRIGHT },
        "players see the revealed area",
      );
      await expectMapBrightness(
        player,
        image,
        image.lowerRoomPoint,
        { max: PLAYER_FOG_MAX },
        "players do not see fogged areas",
      );
      await player.close();
    });

    test("brush strokes are saved and survive a reload", async ({
      page,
      request,
    }) => {
      const title = uniqueTitle("fog-brush");
      await openDm(page);
      await uploadMapViaLibrary(page, image.filePath, title);
      await shroudAll(page);
      await expectMapBrightness(
        page,
        image,
        image.upperRoomPoint,
        DM_FOG,
        "shroud all covers the map",
      );

      await selectDmTool(page, "Brush");
      const fogSaved = page.waitForResponse(
        (response) =>
          /\/api\/map\/[^/]+\/fog$/.test(response.url()) &&
          response.request().method() === "POST",
      );
      await dragOnMap(page, image, [220, 265], [700, 265]);
      expect((await fogSaved).ok()).toBe(true);
      await expectMapBrightness(
        page,
        image,
        image.upperRoomPoint,
        { min: BRIGHT },
        "the brushed area is revealed",
      );

      const { id } = await findMapByTitle(request, title);
      await page.reload();
      await expect(page.locator("canvas").first()).toBeVisible();
      expect(
        await page.evaluate(() => window.localStorage.getItem("loadedMapId")),
      ).toBe(JSON.stringify(id));
      await expectMapBrightness(
        page,
        image,
        image.upperRoomPoint,
        { min: BRIGHT },
        "the brushed area is still revealed",
      );
      await expectMapBrightness(
        page,
        image,
        image.lowerRoomPoint,
        DM_FOG,
        "unbrushed areas stay fogged",
      );
    });

    test("Ctrl+S sends the map loaded last", async ({ page, request }) => {
      await setActiveMap(request, mapA.id);
      await openDmMap(page, mapA.id);
      await loadMapViaLibrary(page, mapB.title);
      await expectMapBrightness(
        page,
        mapB,
        mapB.fogPoint,
        DM_FOG,
        "map B is shown",
      );
      await page.keyboard.press("Control+s");
      await expect
        .poll(async () => (await getActiveMap(request))?.id)
        .toBe(mapB.id);
      await setActiveMap(request, mapA.id);
    });
  });
}
