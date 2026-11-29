import { expect, Page, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import { uploadMapImage as image } from "./support/fixture";
import {
  clickOnMap,
  imageToScreen,
  openDm,
  uploadMapViaLibrary,
} from "./support/map";

const toolButton = (page: Page, name: string) =>
  page
    .getByRole("toolbar", { name: "Map tools" })
    .getByRole("button", { name, exact: true });

const expectActiveTool = (page: Page, name: string) =>
  expect(toolButton(page, name)).toHaveAttribute("aria-pressed", "true");

test("tool keys select the DM tools and toggle the fog mode", async ({
  page,
}) => {
  await openDm(page);
  await expectActiveTool(page, "Move");

  for (const [key, tool] of [
    ["b", "Brush"],
    ["m", "Area"],
    ["p", "Mark"],
    ["t", "Token"],
    ["v", "Move"],
  ] as const) {
    await page.keyboard.press(key);
    await expectActiveTool(page, tool);
  }
  // The old number keys no longer switch tools.
  await page.keyboard.press("2");
  await expectActiveTool(page, "Move");

  await expectActiveTool(page, "Reveal");
  await page.keyboard.press("x");
  await expectActiveTool(page, "Shroud");
  await page.keyboard.press("x");
  await expectActiveTool(page, "Reveal");

  await expect(toolButton(page, "Brush")).toHaveAttribute(
    "aria-keyshortcuts",
    "B",
  );
});

test("bracket keys change the brush size", async ({ page }) => {
  await openDm(page);
  await page.keyboard.press("b");
  await toolButton(page, "Brush").click();
  const size = page.getByRole("slider");
  await expect(size).toHaveAttribute("aria-valuenow", "50");

  await page.keyboard.press("]");
  await expect(size).toHaveAttribute("aria-valuenow", "60");
  await page.keyboard.press("[");
  await page.keyboard.press("[");
  await expect(size).toHaveAttribute("aria-valuenow", "45");
});

test("shortcuts are ignored while typing or in a modal dialog", async ({
  page,
}) => {
  await openDm(page);
  await page.keyboard.press("t");
  await toolButton(page, "Token").click();
  await page.getByLabel("Label", { exact: true }).check();
  const label = page.getByLabel("Label text");
  await label.click();
  await page.keyboard.type("vbmx[]");
  await expect(label).toHaveValue("vbmx[]");
  await expectActiveTool(page, "Token");
  await expectActiveTool(page, "Reveal");

  await page.keyboard.press("Escape");
  await page.getByText("Map Library", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("heading").first().click();
  await page.keyboard.press("b");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expectActiveTool(page, "Token");
});

test("Ctrl+C and Ctrl+V copy the selected token to the pointer and Delete removes it", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-clipboard");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const tokens = async () => (await getMap(request, mapId)).tokens;

  await page.keyboard.press("t");
  await clickOnMap(page, image, [400, 300]);
  await expect.poll(async () => (await tokens()).length).toBe(1);

  await page.keyboard.press("v");
  await clickOnMap(page, image, [400, 340]);
  await expect(page.getByText("Token Properties")).toBeVisible();
  await page.keyboard.press("Control+c");
  await clickOnMap(page, image, [100, 100]);
  await expect(page.getByText("Token Properties")).toBeHidden();
  await page.mouse.move(...(await imageToScreen(page, image, [1000, 800])));
  await page.keyboard.press("Control+v");
  await expect.poll(async () => (await tokens()).length).toBe(2);
  const pasted = (await tokens()).find((token) => token.x > 700)!;
  expect(Math.abs(pasted.x - 1000)).toBeLessThan(15);
  expect(Math.abs(pasted.y - 800)).toBeLessThan(15);

  // Native paste still works in text fields.
  await page.keyboard.press("t");
  await toolButton(page, "Token").click();
  await page.getByLabel("Label", { exact: true }).check();
  const label = page.getByLabel("Label text");
  await label.fill("goblin");
  await label.selectText();
  await page.keyboard.press("Control+c");
  await label.press("End");
  await page.keyboard.press("Control+v");
  await expect(label).toHaveValue("goblingoblin");
  await page.keyboard.press("Escape");

  await page.keyboard.press("v");
  await clickOnMap(page, image, [1000, 840]);
  await expect(page.getByText("Token Properties")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect.poll(async () => (await tokens()).length).toBe(1);
  expect((await tokens())[0].x).toBeLessThan(700);
});
