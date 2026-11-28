import { expect, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import { uploadMapImage as image } from "./support/fixture";
import { openDm, uploadMapViaLibrary } from "./support/map";

test("the DM adds a grid and toggles its visibility", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("grid");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  await page.getByText("Grid", { exact: true }).click();
  await page.getByRole("button", { name: "Add Grid", exact: true }).click();
  await page.getByRole("button", { name: /Confirm/ }).click();
  await expect
    .poll(async () => (await getMap(request, mapId)).grid)
    .toMatchObject({ columnWidth: 50, columnHeight: 50 });

  await page.getByText("Grid", { exact: true }).click();
  await page.getByText("Show Grid", { exact: true }).click();
  await expect
    .poll(async () => (await getMap(request, mapId)).showGrid)
    .toBe(true);
  await page.getByText("Show Grid to players", { exact: true }).click();
  await expect
    .poll(async () => (await getMap(request, mapId)).showGridToPlayers)
    .toBe(true);
});
