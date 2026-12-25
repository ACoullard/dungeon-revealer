import { expect, test } from "@playwright/test";
import { findMapByTitle, listMaps, uniqueTitle } from "./support/api";
import { mapA, uploadMapImage as image } from "./support/fixture";
import { openDm, uploadMapViaLibrary } from "./support/map";

test("the DM renames and deletes a map in the map library", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("library");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  await page.getByText("Map Library", { exact: true }).click();
  const library = page.getByRole("dialog", { name: "Map Library" });
  await library.getByRole("button", { name: title }).click();

  const renamed = `${title} renamed`;
  await library.getByRole("button", { name: "Rename map" }).click();
  const titleInput = page
    .getByRole("dialog", { name: "Rename Map" })
    .getByLabel("Title");
  await expect(titleInput).toHaveValue(title);
  await titleInput.fill(renamed);
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(library.getByRole("button", { name: renamed })).toBeVisible();
  await expect
    .poll(async () => (await findMapByTitle(request, renamed)).id)
    .toBe(mapId);

  await library.getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("alertdialog", { name: "Delete Map" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(library.getByRole("button", { name: renamed })).toBeHidden();
  await expect
    .poll(async () =>
      (await listMaps(request)).maps.some((map) => map.id === mapId),
    )
    .toBe(false);
});

test("the DM filters the map library", async ({ page }) => {
  const title = uniqueTitle("library-filter");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);

  await page.getByText("Map Library", { exact: true }).click();
  const library = page.getByRole("dialog", { name: "Map Library" });
  const filter = library.getByLabel("Filter maps");
  await filter.fill(title);
  await expect(library.getByRole("button", { name: mapA.title })).toBeHidden();
  await library.getByRole("button", { name: title }).click();
  await expect(library.getByRole("button", { name: "Load Map" })).toBeVisible();

  await filter.fill("");
  await expect(library.getByRole("button", { name: mapA.title })).toBeVisible();
});
