import { expect, test } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { goblinLairNote } from "./support/fixture";
import { openDm } from "./support/map";

const openNotes = async (page: import("@playwright/test").Page) => {
  await openDm(page);
  await page.getByText("Notes", { exact: true }).first().click();
  await expect(page.getByPlaceholder("Search Note")).toBeVisible();
};

test("notes created with 1.17.1 are found by full text search", async ({
  page,
}) => {
  await openNotes(page);
  await page.getByPlaceholder("Search Note").fill("waterfall");
  await expect(
    page.getByRole("button", { name: goblinLairNote.title }),
  ).toBeVisible();
});

test("the DM creates a note and finds it again", async ({ page }) => {
  const title = uniqueTitle("note");
  const word = `${title}word`;
  await openNotes(page);
  await page.getByRole("button", { name: "Create new note" }).click();

  const titleInput = page.locator('input[value="<Untitled Note>"]');
  await titleInput.fill(title);
  await page.locator(".monaco-editor").first().click();
  await page.keyboard.type(`A note about the ${word}.`);

  // Edits are saved in the background; wait until the search index has them.
  await expect(async () => {
    await page.getByPlaceholder("Search Note").fill("");
    await page.getByPlaceholder("Search Note").fill(word);
    await expect(page.getByRole("button", { name: title })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass();
});

test("style blocks in notes style their content", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "peristedDiceNotes",
      JSON.stringify(
        '<style>.custom { color: rgb(255, 0, 0); }</style>\n\n<div class="custom">Styled text</div>',
      ),
    );
  });
  await openDm(page);
  await page.getByRole("button", { name: "Dice Roll Notes" }).click();
  await expect(page.getByText("Styled text")).toHaveCSS(
    "color",
    "rgb(255, 0, 0)",
  );
});
