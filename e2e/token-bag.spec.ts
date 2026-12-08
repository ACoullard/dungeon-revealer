import { expect, Page, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import { ImagePoint, uploadMapImage as image } from "./support/fixture";
import {
  clickOnMap,
  imageToScreen,
  openDm,
  selectDmTool,
  uploadMapViaLibrary,
} from "./support/map";

const stampingStatus = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Stamping" });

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
  await expect(row).toContainText(titleA);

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
  await expect(row).toContainText(titleB);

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
