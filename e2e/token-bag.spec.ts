import { expect, Page, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import {
  compendiumDataset,
  goblinLairNote,
  ImagePoint,
  uploadMapImage as image,
} from "./support/fixture";
import { importCompendiumFolder } from "./support/compendium";
import {
  clickOnMap,
  imageToScreen,
  openDm,
  selectDmTool,
  uploadMapViaLibrary,
} from "./support/map";

const stampingStatus = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Stamping" });

const saveNewTemplate = async (page: Page, name: string) => {
  const editor = page.getByRole("dialog", { name: "New Template" });
  await editor.getByLabel("Name in the bag").fill(name);
  await editor.getByRole("button", { name: "Add to Token Bag" }).click();
  await expect(editor).toBeHidden();
};

/** Stamps one copy of a template and stops stamping. */
const stampTemplate = async (page: Page, name: string, point: ImagePoint) => {
  const bag = page.getByRole("dialog", { name: "Token Bag" });
  await bag.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(stampingStatus(page)).toContainText(name);
  await clickOnMap(page, image, point);
  await page.keyboard.press("Escape");
};

/** Places a token with the token tool and selects it with the move tool. */
const addToken = async (page: Page, point: ImagePoint) => {
  await selectDmTool(page, "Token");
  await clickOnMap(page, image, point);
  await selectDmTool(page, "Move");
};

const addTokenToBag = async (
  page: Page,
  point: ImagePoint,
  kind: "Template" | "Unique",
  name: string,
) => {
  await clickOnMap(page, image, point, { button: "right" });
  await page
    .getByRole("menuitem", { name: `Add to Token Bag as ${kind}` })
    .click();
  const editor = page.getByRole("dialog", {
    name: kind === "Template" ? "Edit Template" : "Edit Unique Token",
  });
  await editor.getByLabel("Name in the bag").fill(name);
  return editor;
};

test("the DM stamps independent copies of a Token Bag template", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-bag-template");
  const templateName = uniqueTitle("Goblin");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const tokens = async () => (await getMap(request, mapId)).tokens;

  await addToken(page, [400, 300]);
  await expect.poll(async () => (await tokens()).length).toBe(1);
  const [source] = await tokens();

  const editor = await addTokenToBag(
    page,
    [400, 340],
    "Template",
    templateName,
  );
  await editor.getByLabel("Number copies").click();
  await editor.getByLabel("DM notes").fill("HP 7");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden();

  const bag = page.getByRole("dialog", { name: "Token Bag" });
  await bag
    .getByRole("button", { name: new RegExp(`^${templateName}`) })
    .click();
  await expect(stampingStatus(page)).toContainText(templateName);
  await clickOnMap(page, image, [700, 900]);
  await expect.poll(async () => (await tokens()).length).toBe(2);
  await clickOnMap(page, image, [1050, 900]);
  await expect.poll(async () => (await tokens()).length).toBe(3);

  const copies = (await tokens()).filter((token) => token.id !== source.id);
  expect(copies.map((token) => token.label).sort()).toEqual([
    `${source.label} 1`.trim(),
    `${source.label} 2`.trim(),
  ]);
  for (const copy of copies) {
    expect(copy.notes).toBe("HP 7");
    // The size is stored in grid cells, rounded to two decimals.
    expect(copy.radius).toBeCloseTo(source.radius, 0);
  }

  await page.keyboard.press("Escape");
  await expect(stampingStatus(page)).toBeHidden();

  // Without the stamp, clicking a copy selects it. The points avoid the Token Bag window and the chat.
  await clickOnMap(page, image, [700, 940]);
  const panel = page.getByRole("region", { name: "Token Properties" });
  await expect(panel.getByText(`From template: ${templateName}`)).toBeVisible();
  await panel.getByLabel("DM notes").fill("HP 2");
  await expect
    .poll(async () => (await tokens()).map((token) => token.notes).sort())
    .toEqual(["", "HP 2", "HP 7"]);
});

test("the DM takes a unique token out of the Token Bag onto several maps", async ({
  page,
  request,
}) => {
  const titleA = uniqueTitle("token-bag-unique-a");
  const titleB = uniqueTitle("token-bag-unique-b");
  const uniqueName = uniqueTitle("Strahd");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, titleA);
  const { id: mapA } = await findMapByTitle(request, titleA);

  await addToken(page, [400, 300]);
  await expect
    .poll(async () => (await getMap(request, mapA)).tokens.length)
    .toBe(1);
  const editor = await addTokenToBag(page, [400, 340], "Unique", uniqueName);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden();
  const [onA] = (await getMap(request, mapA)).tokens;
  expect(onA.bagItemId).toEqual(expect.any(String));

  await uploadMapViaLibrary(page, image.filePath, titleB);
  const { id: mapB } = await findMapByTitle(request, titleB);
  const bag = page.getByRole("dialog", { name: "Token Bag" });
  const row = bag.getByRole("listitem").filter({ hasText: uniqueName });
  await expect(
    row.getByRole("button", { name: `Place ${uniqueName} on this map` }),
  ).toBeVisible();

  const canvas = page.locator("canvas").first();
  const canvasBox = (await canvas.boundingBox())!;
  const [dropX, dropY] = await imageToScreen(page, image, [800, 600]);
  await row.dragTo(canvas, {
    targetPosition: { x: dropX - canvasBox.x, y: dropY - canvasBox.y },
  });
  await expect
    .poll(async () => (await getMap(request, mapB)).tokens.length)
    .toBe(1);
  const [onB] = (await getMap(request, mapB)).tokens;
  expect(onB.bagItemId).toBe(onA.bagItemId);
  expect(Math.abs(onB.x - 800)).toBeLessThan(15);
  await expect(
    row.getByRole("button", { name: `Select ${uniqueName} on the map` }),
  ).toBeVisible();

  // The dropped token is selected; shared properties sync to the other map.
  const panel = page.getByRole("region", { name: "Token Properties" });
  await expect(panel.getByText(`Unique: ${uniqueName}`)).toBeVisible();
  await panel.getByLabel("Title").fill("The Count");
  await panel.getByLabel("Position locked").click();
  await expect
    .poll(async () => (await getMap(request, mapA)).tokens[0].label)
    .toBe("The Count");
  await expect
    .poll(async () => (await getMap(request, mapB)).tokens[0].isLocked)
    .toBe(true);
  expect((await getMap(request, mapA)).tokens[0].isLocked).toBe(false);
});

test("the DM adds a note to the Token Bag as a template", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-bag-note");
  const templateName = uniqueTitle("Lair");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  await page.getByText("Notes", { exact: true }).first().click();
  await page.getByPlaceholder("Search Note").fill("waterfall");
  await page.getByRole("button", { name: goblinLairNote.title }).click();
  const noteWindow = page.getByRole("dialog", { name: goblinLairNote.title });
  await noteWindow.getByText("waterfall", { exact: false }).first().click({
    button: "right",
  });
  await page
    .getByRole("menuitem", { name: "Add to Token Bag as Template" })
    .click();
  const editor = page.getByRole("dialog", { name: "New Template" });
  await expect(editor.getByLabel("Title on the map")).toHaveValue(
    goblinLairNote.title,
  );
  await expect(editor.getByRole("button", { name: "Open note" })).toBeVisible();

  await saveNewTemplate(page, templateName);
  await noteWindow.getByRole("button", { name: "Close" }).click();
  await stampTemplate(page, templateName, [700, 900]);
  await expect
    .poll(async () => (await getMap(request, mapId)).tokens)
    .toEqual([
      expect.objectContaining({
        label: `${goblinLairNote.title} 1`,
        reference: { type: "note", id: goblinLairNote.id },
      }),
    ]);
});

test("the DM adds a compendium monster to the Token Bag as a template", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-bag-monster");
  const templateName = uniqueTitle("Monster");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  await page.getByText("Compendium", { exact: true }).click();
  const compendium = page.getByRole("dialog", { name: "Compendium" });
  await importCompendiumFolder(
    page,
    compendium,
    "5e (2014)",
    compendiumDataset.path,
  );
  await compendium.getByRole("tab", { name: "Monsters" }).click();
  await compendium.getByLabel("Search monsters").fill("Test");
  const monster = compendium
    .getByRole("list", { name: "Monsters" })
    .getByRole("button")
    .first();
  await monster.click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "Add to Token Bag as Template" })
    .click();

  const editor = page.getByRole("dialog", { name: "New Template" });
  const monsterName = await editor.getByLabel("Title on the map").inputValue();
  expect(monsterName).toMatch(/^Test /);
  await expect(editor.getByRole("button", { name: "Open" })).toBeVisible();

  await saveNewTemplate(page, templateName);
  await page.keyboard.press("Escape");
  await expect(compendium).toBeHidden();
  await stampTemplate(page, templateName, [700, 900]);
  await expect
    .poll(async () => (await getMap(request, mapId)).tokens)
    .toEqual([
      expect.objectContaining({
        label: `${monsterName} 1`,
        monsterId: expect.any(String),
      }),
    ]);
});

test("the Token Bag shows every item again after its filter changed many times", async ({
  page,
}) => {
  const [alpha, bravo, charlie] = ["Alpha", "Bravo", "Charlie"].map((name) =>
    uniqueTitle(`Bag ${name}`),
  );
  await openDm(page);
  await page.getByRole("button", { name: "Token Bag" }).first().click();
  const bag = page.getByRole("dialog", { name: "Token Bag" });
  for (const name of [alpha, bravo, charlie]) {
    await bag.getByRole("button", { name: "New" }).click();
    await page.getByRole("menuitem", { name: "Template" }).click();
    await saveNewTemplate(page, name);
  }
  const item = (name: string) =>
    bag.getByRole("button", { name: new RegExp(`^${name}`) });
  const filter = bag.getByLabel("Filter Token Bag");

  // Enough distinct filters for Relay to garbage collect the unfiltered list's items.
  for (let cut = 0; cut < 7; cut++) {
    for (const [shown, hidden] of [
      [alpha, bravo],
      [bravo, alpha],
    ]) {
      await filter.fill(shown.slice(0, shown.length - cut));
      await expect(item(shown)).toBeVisible();
      await expect(item(hidden)).toBeHidden();
    }
  }

  await filter.fill("");
  for (const name of [alpha, bravo, charlie]) {
    await expect(item(name)).toBeVisible();
  }
});
