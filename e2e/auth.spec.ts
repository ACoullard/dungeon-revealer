import { Page, expect, test } from "@playwright/test";
import { mapA } from "./support/fixture";
import {
  DM_PASSWORD,
  PC_PASSWORD,
  PROTECTED_SERVER_URL,
} from "./support/servers";

test.use({ baseURL: PROTECTED_SERVER_URL });

const expectRejected = async (page: Page) => {
  await expect(
    page.getByText("Invalid Password", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again." }).click();
};

test("players need the player password", async ({ page }) => {
  await page.goto("/");
  const password = page.getByPlaceholder("Player Password");
  await password.fill("wrong");
  await page.getByRole("button", { name: "Log In" }).click();
  await expectRejected(page);

  await password.fill(PC_PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page.locator("canvas").first()).toBeVisible();
});

test("the DM needs the DM password", async ({ page }) => {
  await page.goto("/dm");
  const password = page.getByPlaceholder("DM Password");
  await password.fill(PC_PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await expectRejected(page);

  await password.fill(DM_PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await expect(page.getByText("Map Library", { exact: true })).toBeVisible();
});

test("the API enforces roles", async ({ request }) => {
  const as = (password?: string) =>
    password ? { Authorization: `Bearer ${password}` } : undefined;

  expect((await request.get("/api/map", { headers: as() })).status()).toBe(401);
  expect(
    (await request.get("/api/map", { headers: as(PC_PASSWORD) })).status(),
  ).toBe(200);
  expect(
    (
      await request.get(`/api/map/${mapA.id}`, { headers: as(PC_PASSWORD) })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.get(`/api/map/${mapA.id}`, { headers: as(DM_PASSWORD) })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.get(`/api/map/${mapA.id}/map`, {
        params: { authorization: PC_PASSWORD },
      })
    ).status(),
  ).toBe(200);
});
