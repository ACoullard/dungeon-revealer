import { expect, test } from "@playwright/test";
import { assetPath } from "./support/fixture";
import { dropFileForImport, openDm } from "./support/map";

test("the DM imports notes from a dropped zip archive", async ({ page }) => {
  await openDm(page);
  await dropFileForImport(
    page,
    assetPath("notes-import.zip"),
    "notes-import.zip",
    "application/x-zip-compressed",
  );

  const dialog = page.getByRole("dialog", { name: "Import Notes" });
  await dialog.getByRole("button", { name: "Start Import" }).click();
  await expect(dialog.getByText("Imported 2 notes (1 failed).")).toBeVisible();
  await dialog.getByRole("button", { name: "Show logs" }).click();
  await expect(dialog.getByRole("radio", { name: "Failed" })).toBeChecked();
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await expect(dialog).toBeHidden();

  await page.getByText("Notes", { exact: true }).first().click();
  await page.getByPlaceholder("Search Note").fill("Imported First");
  await expect(
    page.getByRole("button", { name: "Imported First" }),
  ).toBeVisible();
});
