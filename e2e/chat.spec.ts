import { expect, test } from "@playwright/test";
import { uniqueTitle } from "./support/api";
import { openDm, openPlayerMap } from "./support/map";

test("chat messages and dice rolls reach other players", async ({
  page,
  browser,
}) => {
  const player = await browser.newPage();
  await openPlayerMap(player);
  await openDm(page);

  const message = uniqueTitle("hello party");
  await page.getByPlaceholder("Write something!").fill(`${message} [1d20]`);
  await page.getByPlaceholder("Write something!").press("Enter");

  await expect(player.getByText(message)).toBeVisible();
  await expect(player.getByText(/\(d20\)\s*=\s*\d+/).first()).toBeVisible();
  await player.close();
});
