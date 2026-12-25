import { expect, test } from "@playwright/test";
import { MapToken, findMapByTitle, getMap, uniqueTitle } from "./support/api";
import {
  goblinLairNote,
  ImagePoint,
  uploadMapImage as image,
} from "./support/fixture";
import {
  clickOnMap,
  dragOnMap,
  imageToScreen,
  openDm,
  readPixels,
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

test("the DM selects tokens by dragging a box around them", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-box-select");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  await selectDmTool(page, "Token");
  const centers: Array<ImagePoint> = [
    [300, 300],
    [600, 300],
    [400, 900],
  ];
  for (const [index, center] of centers.entries()) {
    await clickOnMap(page, image, center);
    await expect
      .poll(async () => (await getMap(request, mapId)).tokens.length)
      .toBe(index + 1);
  }
  await selectDmTool(page, "Move");

  const boxSelect = async (
    from: ImagePoint,
    to: ImagePoint,
    modifiers = ["Shift"],
  ) => {
    for (const key of modifiers) await page.keyboard.down(key);
    await dragOnMap(page, image, from, to);
    for (const key of modifiers) await page.keyboard.up(key);
  };
  const singleTokenPanel = page.getByText("Token Properties");

  // Selects by center: the box overlaps the second token, but not its center.
  await boxSelect([150, 150], [550, 450]);
  await expect(singleTokenPanel).toBeVisible();

  const insideBox = await imageToScreen(page, image, [400, 180]);
  const [before] = await readPixels(page, [insideBox]);
  await page.keyboard.down("Shift");
  await page.mouse.move(...(await imageToScreen(page, image, [150, 150])));
  await page.mouse.down();
  await page.mouse.move(...(await imageToScreen(page, image, [800, 450])), {
    steps: 8,
  });
  const [during] = await readPixels(page, [insideBox]);
  expect(during, "the selection box is drawn").not.toEqual(before);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.getByText("2 Tokens selected")).toBeVisible();

  await boxSelect([250, 750], [600, 1100], ["Shift", "ControlOrMeta"]);
  await expect(page.getByText("3 Tokens selected")).toBeVisible();

  await boxSelect([700, 600], [950, 800]);
  await expect(page.getByText("3 Tokens selected")).toBeHidden();
  await expect(singleTokenPanel).toBeHidden();

  // The map did not pan, so the token is still where it was placed.
  await clickOnMap(page, image, [400, 940]);
  await expect(singleTokenPanel).toBeVisible();
});

test("the DM drags a selection of tokens as a group", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-group-drag");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);
  const tokens = async () => (await getMap(request, mapId)).tokens;

  await selectDmTool(page, "Token");
  const centers: Array<ImagePoint> = [
    [300, 300],
    [600, 300],
    [400, 900],
  ];
  for (const [index, center] of centers.entries()) {
    await clickOnMap(page, image, center);
    await expect.poll(async () => (await tokens()).length).toBe(index + 1);
  }
  const [first, second, locked] = await tokens();

  await selectDmTool(page, "Move");
  await clickOnMap(page, image, [400, 940]);
  await page
    .getByRole("region", { name: "Token Properties" })
    .getByLabel("Position locked")
    .click();
  await expect
    .poll(async () => (await tokens()).find(({ id }) => id === locked.id))
    .toMatchObject({ isLocked: true });

  await page.keyboard.down("Shift");
  await dragOnMap(page, image, [150, 150], [800, 1100]);
  await page.keyboard.up("Shift");
  await expect(page.getByText("3 Tokens selected")).toBeVisible();

  // The other tokens follow during the drag, not only on release.
  const secondTarget = await imageToScreen(page, image, [800, 600]);
  const [before] = await readPixels(page, [secondTarget]);
  await page.mouse.move(...(await imageToScreen(page, image, [300, 340])));
  await page.mouse.down();
  await page.mouse.move(...(await imageToScreen(page, image, [500, 640])), {
    steps: 8,
  });
  const [during] = await readPixels(page, [secondTarget]);
  expect(during, "the second token moves with the first").not.toEqual(before);
  await page.mouse.up();

  await expect
    .poll(async () => (await tokens()).find(({ id }) => id === first.id)?.y)
    .toBeGreaterThan(550);
  const moved = await tokens();
  const byId = (id: string) => moved.find((token) => token.id === id)!;
  expectNear(byId(first.id), [500, 600]);
  expect(byId(second.id).x - byId(first.id).x).toBeCloseTo(second.x - first.x);
  expect(byId(second.id).y - byId(first.id).y).toBeCloseTo(second.y - first.y);
  expect(byId(locked.id)).toMatchObject({ x: locked.x, y: locked.y });

  await page.reload();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.keyboard.down("Shift");
  await dragOnMap(page, image, [420, 420], [900, 750]);
  await page.keyboard.up("Shift");
  await expect(page.getByText("2 Tokens selected")).toBeVisible();
});

test("the DM links a note and picks an image in the token panel", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-note");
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

  await panel.getByRole("button", { name: "Link note" }).click();
  const linkDialog = page.getByRole("dialog", { name: "Link Note" });
  await linkDialog.getByLabel("Search notes").fill("waterfall");
  await linkDialog.getByRole("button", { name: goblinLairNote.title }).click();
  await expect(
    linkDialog.getByText("waterfall", { exact: false }).first(),
  ).toBeVisible();
  await linkDialog
    .getByRole("button", { name: "Link Note", exact: true })
    .click();
  await expect(linkDialog).toBeHidden();
  await expect
    .poll(async () => (await token()).reference)
    .toEqual({ type: "note", id: goblinLairNote.id });
  await expect(
    page.getByRole("region", { name: goblinLairNote.title }),
  ).toBeVisible();

  await panel.getByRole("button", { name: "Add", exact: true }).click();
  const upload = page.getByRole("button", { name: "Upload new image" });
  await expect(upload).toBeVisible();
  await page.getByLabel("Filter token images").fill(uniqueTitle("no-match"));
  await expect(upload).toBeVisible();
  await page.getByLabel("Clear filter").click();
  await expect(upload).toBeVisible();
});
