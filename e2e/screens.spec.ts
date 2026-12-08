/**
 * Captures each screen for visual review (`npm run test:screens`). Nothing is asserted
 * beyond reaching the screen. Output: `.screens/<SCREENS_LABEL or "current">/<name>.png`.
 */
import * as fs from "fs";
import * as path from "path";
import { expect, Page, test } from "@playwright/test";
import { PROTECTED_SERVER_URL } from "./support/servers";
import {
  assetPath,
  goblinLairNote,
  mapA,
  tokens,
  uploadMapImage,
} from "./support/fixture";
import {
  clickOnMap,
  dropFileForImport,
  imageToScreen,
  openDmMap,
  openPlayerMap,
  selectDmTool,
} from "./support/map";

const outputDirectory = path.join(
  __dirname,
  "..",
  ".screens",
  process.env.SCREENS_LABEL ?? "current",
);

const capture = async (page: Page, name: string) => {
  // Let transitions and lazy panels settle.
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outputDirectory, `${name}.png`) });
};

const emptyMapPoint = [100, 1100] as const;

test.describe("dm", () => {
  test.beforeEach(async ({ page }) => {
    await openDmMap(page, mapA.id);
  });

  test("main", async ({ page }) => {
    await capture(page, "dm-main");
  });

  for (const tool of ["Brush", "Area", "Mark", "Token"]) {
    test(`tool ${tool}`, async ({ page }) => {
      await selectDmTool(page, tool);
      await capture(page, `dm-tool-${tool.toLowerCase()}`);
    });
  }

  test("grid settings", async ({ page }) => {
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await capture(page, "dm-grid-settings");
  });

  test("grid configurator", async ({ page }) => {
    await page.getByRole("button", { name: "Grid", exact: true }).click();
    await page.getByRole("button", { name: "Edit Grid" }).click();
    await capture(page, "dm-grid-configurator");
  });

  test("shroud all confirmation", async ({ page }) => {
    await page.getByText("Shroud All", { exact: true }).click();
    await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
    await capture(page, "dm-shroud-all-confirm");
  });

  test("map library", async ({ page }) => {
    await page.getByText("Map Library", { exact: true }).click();
    await expect(page.getByText(mapA.title).first()).toBeVisible();
    await capture(page, "dm-map-library");
  });

  test("media library", async ({ page }) => {
    await page.getByText("Media Library", { exact: true }).click();
    const library = page.getByRole("dialog");
    await library
      .locator('input[type="file"]')
      .setInputFiles(uploadMapImage.filePath);
    await expect(library.locator("img").first()).toBeVisible();
    await capture(page, "dm-media-library");
  });

  test("import image", async ({ page }) => {
    await dropFileForImport(
      page,
      uploadMapImage.filePath,
      "upload-map.png",
      "image/png",
    );
    await expect(page.getByRole("dialog")).toBeVisible();
    await capture(page, "dm-import-image");
  });

  test("import notes", async ({ page }) => {
    await dropFileForImport(
      page,
      assetPath("notes-import.zip"),
      "notes-import.zip",
      "application/zip",
    );
    await page.getByRole("button", { name: "Start Import" }).click();
    await page.getByRole("button", { name: "Show logs" }).click();
    await capture(page, "dm-import-notes");
  });

  test("token image cropper", async ({ page }) => {
    const [clientX, clientY] = await imageToScreen(page, mapA, emptyMapPoint);
    const dataTransfer = await page.evaluateHandle((base64) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(
        new File([bytes], "portrait.png", { type: "image/png" }),
      );
      return dataTransfer;
    }, fs.readFileSync(uploadMapImage.filePath).toString("base64"));
    await page
      .locator("canvas")
      .first()
      .dispatchEvent("drop", { dataTransfer, clientX, clientY });
    await expect(page.getByRole("dialog")).toBeVisible();
    await capture(page, "dm-token-image-cropper");
  });

  test("notes", async ({ page }) => {
    await page.getByText("Notes", { exact: true }).first().click();
    await page.getByRole("button", { name: goblinLairNote.title }).click();
    await capture(page, "dm-notes");
  });

  test("note editor", async ({ page }) => {
    await page.getByText("Notes", { exact: true }).first().click();
    await page.getByRole("button", { name: goblinLairNote.title }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.locator(".monaco-editor").first()).toBeVisible();
    await capture(page, "dm-note-editor");
  });

  test("note access", async ({ page }) => {
    await page.getByText("Notes", { exact: true }).first().click();
    await page.getByRole("button", { name: goblinLairNote.title }).click();
    await page.getByRole("button", { name: "Edit access" }).click();
    await capture(page, "dm-note-access");
  });

  test("note search", async ({ page }) => {
    await page.keyboard.press("Control+Shift+F");
    await page.keyboard.type("goblin");
    await expect(page.getByText(goblinLairNote.title).first()).toBeVisible();
    await capture(page, "dm-note-search");
  });

  test("token selected", async ({ page }) => {
    await clickOnMap(page, mapA, tokens.goblin.center);
    await capture(page, "dm-token-selected");
  });

  test("token image picker", async ({ page }) => {
    await clickOnMap(page, mapA, tokens.goblin.center);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await capture(page, "dm-token-image-picker");
  });

  test("tokens selected", async ({ page }) => {
    await clickOnMap(page, mapA, tokens.goblin.center);
    await page.keyboard.down("Control");
    await clickOnMap(page, mapA, tokens.hidden.center);
    await page.keyboard.up("Control");
    await capture(page, "dm-tokens-selected");
  });

  test("token context menu", async ({ page }) => {
    await clickOnMap(page, mapA, tokens.goblin.center, { button: "right" });
    await capture(page, "dm-token-context-menu");
  });

  test("token bag", async ({ page }) => {
    await clickOnMap(page, mapA, tokens.goblin.center, { button: "right" });
    await page
      .getByRole("menuitem", { name: "Add to Token Bag as Template" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Edit Template" }),
    ).toBeVisible();
    await capture(page, "dm-token-bag-editor");
    await page.getByRole("button", { name: "Save" }).click();
    await capture(page, "dm-token-bag");
    await page
      .getByRole("dialog", { name: "Token Bag" })
      .getByRole("button", { name: /Goblin/ })
      .first()
      .click();
    await page.mouse.move(...(await imageToScreen(page, mapA, emptyMapPoint)));
    await capture(page, "dm-token-bag-stamp");
  });

  test("map context menu", async ({ page }) => {
    await clickOnMap(page, mapA, emptyMapPoint, { button: "right" });
    await capture(page, "dm-map-context-menu");
  });

  test("chat with dice roll", async ({ page }) => {
    const input = page.getByPlaceholder("Write something!");
    await input.fill("Attack [1d20+3]");
    await input.press("Enter");
    await expect(page.getByText(/\(d20\)/).first()).toBeVisible();
    await capture(page, "dm-chat");
  });

  test("chat users", async ({ page }) => {
    await page.getByRole("tab", { name: /^Users/ }).click();
    await capture(page, "dm-chat-users");
  });

  test("chat settings", async ({ page }) => {
    await page.getByRole("tab", { name: "Settings" }).click();
    await capture(page, "dm-chat-settings");
  });

  test("dice roll notes", async ({ page }) => {
    await page.getByRole("button", { name: "Dice Roll Notes" }).click();
    await capture(page, "dm-dice-roll-notes");
  });
});

test("player main", async ({ page }) => {
  await openPlayerMap(page);
  await capture(page, "player-main");
});

test("authentication", async ({ page }) => {
  await page.goto(`${PROTECTED_SERVER_URL}/dm`);
  await expect(page.locator("input").first()).toBeVisible();
  await capture(page, "auth-dm");
});
