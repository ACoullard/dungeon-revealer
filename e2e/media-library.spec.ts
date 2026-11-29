import { expect, test } from "@playwright/test";
import { uploadMapImage } from "./support/fixture";
import { openDm } from "./support/map";

test("the DM uploads, renames and deletes an image in the media library", async ({
  page,
}) => {
  await openDm(page);
  await page.getByText("Media Library", { exact: true }).click();
  const library = page.getByRole("dialog", { name: "Media Library" });

  await library
    .locator('input[type="file"]')
    .setInputFiles(uploadMapImage.filePath);
  const image = library.getByRole("listitem").filter({ hasText: "upload-map" });
  await expect(image.first()).toBeVisible();

  const title = `image-${Date.now()}`;
  await image.first().hover();
  await image.first().getByRole("button", { name: "Edit" }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit Image" });
  await editDialog.getByLabel("Title").fill(title);
  await editDialog.getByRole("button", { name: "Save" }).click();
  const renamed = library.getByRole("listitem").filter({ hasText: title });
  await expect(renamed).toBeVisible();

  await renamed.hover();
  await renamed.getByRole("button", { name: "Edit" }).click();
  await editDialog.getByRole("button", { name: "Delete" }).click();
  await expect(renamed).toBeHidden();
});
