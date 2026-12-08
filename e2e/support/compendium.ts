import { expect, type Locator, type Page } from "@playwright/test";

/** Chooses the folder of an edition in the Data tab of the open Compendium dialog and imports it. */
export const importCompendiumFolder = async (
  page: Page,
  compendium: Locator,
  edition: "5e (2014)" | "5.5e (2024)",
  folderPath: string,
) => {
  await compendium.getByRole("tab", { name: "Data" }).click();
  const source = compendium.getByRole("listitem", { name: edition });
  await source.getByRole("button", { name: "Choose Folder" }).click();
  const dialog = page.getByRole("dialog", {
    name: `Choose the ${edition} Folder`,
  });
  await dialog.getByLabel("Folder path").fill(folderPath);
  await dialog.getByLabel("Folder path").press("Enter");
  await expect(
    dialog.getByRole("list", { name: "Folders" }).getByText("bestiary"),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Use This Folder" }).click();
  await expect(dialog).toBeHidden();
  await expect(source).toContainText(folderPath);
  await source.getByRole("button", { name: /^(Re-)?import$/i }).click();
  await expect(source).toContainText("Imported");
  await expect(
    source.getByRole("button", { name: "Choose Folder" }),
  ).toBeEnabled();
  return source;
};
