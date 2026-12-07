import { expect, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import {
  compendiumDataset as dataset,
  compendiumDataset2024 as dataset2024,
  uploadMapImage as image,
} from "./support/fixture";
import {
  clickOnMap,
  openDm,
  selectDmTool,
  uploadMapViaLibrary,
} from "./support/map";

test("the DM imports a compendium folder and links a token to a stat block", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("compendium");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const token = async () => (await getMap(request, mapId)).tokens[0];

  await page.getByText("Compendium", { exact: true }).click();
  const compendium = page.getByRole("dialog", { name: "Compendium" });
  await compendium.getByRole("tab", { name: "Data" }).click();
  const folder = compendium
    .getByRole("listitem")
    .filter({ hasText: dataset.name });
  await expect(folder).toContainText("Not imported");
  await folder.getByRole("button", { name: "Import" }).click();
  await expect(folder).toContainText("2 monsters");

  await compendium.getByRole("tab", { name: "Monsters" }).click();
  await compendium.getByLabel("Search monsters").fill("ogre");
  const results = compendium.getByRole("list", { name: "Monsters" });
  await expect(results.getByText("Test Rat")).toBeHidden();
  await results.getByText(dataset.ogre.name).click();
  await expect(compendium.getByText("Large giant, chaotic evil")).toBeVisible();
  await expect(
    compendium.getByText(
      "Melee Weapon Attack: +6 to hit, reach 5 ft., one target. Hit: 13 (2d8 + 4) bludgeoning damage.",
    ),
  ).toBeVisible();
  await compendium.getByRole("button", { name: "Open in window" }).click();
  await page.keyboard.press("Escape");
  await expect(compendium).toBeHidden();
  const statBlockWindow = page.getByRole("dialog", { name: dataset.ogre.name });
  await expect(statBlockWindow).toContainText("11 (hide armor)");
  await statBlockWindow.getByRole("button", { name: "Close" }).click();
  await expect(statBlockWindow).toBeHidden();

  await selectDmTool(page, "Token");
  await clickOnMap(page, image, [400, 300]);
  await expect.poll(async () => (await token())?.id).toBeTruthy();
  await selectDmTool(page, "Move");
  await clickOnMap(page, image, [400, 340]);
  const panel = page.getByRole("region", { name: "Token Properties" });
  await panel.getByRole("button", { name: "Link", exact: true }).click();

  const linkDialog = page.getByRole("dialog", { name: "Link Stat Block" });
  await linkDialog.getByText(dataset.ogre.name).click();
  await linkDialog.getByRole("button", { name: "Link", exact: true }).click();
  await expect(linkDialog).toBeHidden();
  // No grid: a 150px cell, two cells across for a large creature.
  await expect
    .poll(async () => {
      const { monsterId, label, radius } = await token();
      return { monsterId, label, radius };
    })
    .toEqual({
      monsterId: dataset.ogre.uid,
      label: dataset.ogre.name,
      radius: 135,
    });

  await expect(panel.getByLabel("Title")).toHaveValue(dataset.ogre.name);
  await page.getByRole("button", { name: "Open stat block" }).click();
  await expect(statBlockWindow).toContainText("59 (7d10 + 21)");
});

test("the DM switches between the 2014 and 2024 rules", async ({ page }) => {
  await openDm(page);
  await page.getByText("Compendium", { exact: true }).click();
  const compendium = page.getByRole("dialog", { name: "Compendium" });
  await compendium.getByRole("tab", { name: "Data" }).click();
  for (const name of [dataset.name, dataset2024.name]) {
    const folder = compendium.getByRole("listitem").filter({ hasText: name });
    await folder.getByRole("button", { name: /^(Re-)?import$/i }).click();
    await expect(folder).toContainText("Imported");
  }
  await expect(
    compendium.getByRole("listitem").filter({ hasText: dataset2024.name }),
  ).toContainText("5.5e (2024)");
  const edition = compendium.getByRole("radiogroup", { name: "Rules edition" });
  await expect(
    edition.getByRole("radio", { name: "5.5e (2024)" }),
  ).toBeChecked();

  await compendium.getByRole("tab", { name: "Monsters" }).click();
  await compendium.getByLabel("Search monsters").fill("test ogre");
  const results = compendium.getByRole("list", { name: "Monsters" });
  // The 2014 ogre is reprinted as the brute, so 2024 searches leave it out.
  await expect(results.getByRole("button")).toHaveCount(1);
  await expect(results.getByText("Legacy")).toHaveCount(0);
  await compendium.getByLabel("Search monsters").fill("test rat");
  await expect(
    results.getByRole("button").filter({ hasText: "Test Rat" }),
  ).toContainText("Legacy");
  await compendium.getByLabel("Search monsters").fill("test ogre");
  await results.getByText(dataset2024.ogreBrute.name).click();
  const statBlock = compendium.getByRole("article");
  await expect(statBlock).toContainText("Initiative +1 (11)");
  await expect(statBlock).toContainText(
    "Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage.",
  );
  await expect(statBlock).toContainText(
    "Dexterity Saving Throw: DC 14, one creature within 5 feet. Failure: 9 (2d8) Bludgeoning damage. Success: Half damage.",
  );
  await expect(statBlock).toContainText("Gear Javelin (4)");
  await expect(statBlock).toContainText("CR 2 (XP 450; PB +2)");

  await compendium.getByRole("tab", { name: "Data" }).click();
  await edition.getByRole("radio", { name: "5e (2014)" }).click();
  await compendium.getByRole("tab", { name: "Monsters" }).click();
  await compendium.getByLabel("Search monsters").fill("test ogre");
  await expect(results.getByRole("button")).toHaveCount(1);
  await results.getByText(dataset.ogre.name).click();
  await expect(statBlock).toContainText("Armor Class 11 (hide armor)");
  await expect(compendium.getByText("Legacy")).toHaveCount(0);
  await expect(statBlock).toContainText("Melee Weapon Attack:");
});
