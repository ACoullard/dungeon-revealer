import { expect, test } from "@playwright/test";
import { MapToken, findMapByTitle, getMap, uniqueTitle } from "./support/api";
import { uploadMapImage as image } from "./support/fixture";
import {
  clickOnMap,
  dragOnMap,
  openDm,
  selectDmTool,
  uploadMapViaLibrary,
} from "./support/map";

const expectNear = (token: MapToken, [x, y]: readonly [number, number]) => {
  expect(Math.abs(token.x - x), `token x ${token.x} is near ${x}`).toBeLessThan(
    15,
  );
  expect(Math.abs(token.y - y), `token y ${token.y} is near ${y}`).toBeLessThan(
    15,
  );
};

test("the DM adds, selects, moves and deletes a token", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("tokens");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const tokens = async () => (await getMap(request, mapId)).tokens;

  await selectDmTool(page, "Token");
  await clickOnMap(page, image, [400, 300]);
  await expect.poll(async () => (await tokens()).length).toBe(1);
  const [added] = await tokens();
  expectNear(added, [400, 300]);

  await selectDmTool(page, "Move");
  await clickOnMap(page, image, [400, 340]);
  await expect(page.getByText("Token Properties")).toBeVisible();
  await clickOnMap(page, image, [100, 100]);
  await expect(page.getByText("Token Properties")).toBeHidden();
  // Grab the token off-center so the drag starts on the token, not its label.
  await dragOnMap(page, image, [400, 340], [700, 640]);
  await expect.poll(async () => (await tokens())[0].x).toBeGreaterThan(650);
  expectNear((await tokens())[0], [700, 600]);

  await clickOnMap(page, image, [700, 640], { button: "right" });
  await page.getByText("Delete", { exact: true }).click();
  await expect.poll(async () => (await tokens()).length).toBe(0);
});

test("the DM edits a token in the token panel", async ({
  page,
  context,
  request,
}) => {
  const title = uniqueTitle("token-panel");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const token = async () => (await getMap(request, mapId)).tokens[0];

  await selectDmTool(page, "Token");
  await clickOnMap(page, image, [400, 300]);
  await expect.poll(async () => (await token())?.id).toBeTruthy();
  await selectDmTool(page, "Move");
  await clickOnMap(page, image, [400, 340]);

  const panel = page.getByRole("region", { name: "Token Properties" });
  const { id } = await token();
  await panel.getByText(id.slice(0, 6), { exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText(id);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await panel.getByRole("button", { name: "Copy token ID" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(id);

  await panel.getByLabel("Title").fill("Ogre");
  await expect.poll(async () => (await token()).label).toBe("Ogre");

  await panel.getByLabel("Visible to players").click();
  await expect.poll(async () => (await token()).isVisibleForPlayers).toBe(true);

  await expect(panel.getByLabel("Color", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "orc", exact: true }).click();
  await expect.poll(async () => (await token()).tokenImageId).not.toBeNull();
  await expect(panel.getByLabel("Color", { exact: true })).toBeHidden();
});

test("the DM's token title and notes are saved while typing", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-text");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const token = async () => (await getMap(request, mapId)).tokens[0];

  await selectDmTool(page, "Token");
  await clickOnMap(page, image, [400, 300]);
  await expect.poll(async () => (await token())?.id).toBeTruthy();
  await selectDmTool(page, "Move");
  await clickOnMap(page, image, [400, 340]);

  const panel = page.getByRole("region", { name: "Token Properties" });
  const label = panel.getByLabel("Title");
  const notes = panel.getByLabel("DM notes");
  await notes.pressSequentially("HP 7/12\nPoisoned", { delay: 30 });
  await expect
    .poll(async () => (await token()).notes)
    .toBe("HP 7/12\nPoisoned");
  await expect(notes).toBeFocused();
  await label.clear();
  await label.pressSequentially("Ogre Chief", { delay: 30 });
  await expect.poll(async () => (await token()).label).toBe("Ogre Chief");
  await expect(label).toBeFocused();

  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await clickOnMap(page, image, [400, 340]);
  await expect(label).toHaveValue("Ogre Chief");
  await expect(notes).toHaveValue("HP 7/12\nPoisoned");
});
