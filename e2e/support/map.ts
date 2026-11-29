import * as fs from "fs";
import { expect, Page } from "@playwright/test";
import { PNG } from "pngjs";
import type { ImagePoint } from "./fixture";

export type MapSize = { width: number; height: number };
export type Rgb = readonly [number, number, number];

export const brightness = ([r, g, b]: Rgb) => (r + g + b) / 3;

/**
 * Converts image coordinates to page coordinates for a map in its initial view
 * (centered, fitted into 95% of the canvas, no pan or zoom applied).
 */
export const imageToScreen = async (
  page: Page,
  map: MapSize,
  [x, y]: ImagePoint,
): Promise<ImagePoint> => {
  const box = await page.locator("canvas").first().boundingBox();
  if (!box) throw new Error("Map canvas is not rendered.");
  const scale = Math.min(
    (box.width * 0.95) / map.width,
    (box.height * 0.95) / map.height,
  );
  return [
    box.x + box.width / 2 + (x - map.width / 2) * scale,
    box.y + box.height / 2 + (y - map.height / 2) * scale,
  ];
};

export const readPixels = async (
  page: Page,
  points: ReadonlyArray<ImagePoint>,
): Promise<Array<Rgb>> => {
  const png = PNG.sync.read(await page.screenshot());
  return points.map(([x, y]) => {
    const offset = (Math.round(y) * png.width + Math.round(x)) * 4;
    return [png.data[offset], png.data[offset + 1], png.data[offset + 2]];
  });
};

export const readMapBrightness = async (
  page: Page,
  map: MapSize,
  point: ImagePoint,
) => {
  const [pixel] = await readPixels(page, [
    await imageToScreen(page, map, point),
  ]);
  return brightness(pixel);
};

/** Fully revealed room floor. */
export const BRIGHT = 150;
/** The DM sees fog as a 50% black overlay. */
export const DM_FOG = { min: 60, max: 140 };
/** Players see fog as solid black. */
export const PLAYER_FOG_MAX = 20;

export const expectMapBrightness = async (
  page: Page,
  map: MapSize,
  point: ImagePoint,
  range: { min?: number; max?: number },
  message: string,
) => {
  const { min = 0, max = 255 } = range;
  await expect
    .poll(
      async () => {
        const value = await readMapBrightness(page, map, point);
        return value >= min && value <= max
          ? "in range"
          : `brightness ${value} is outside [${min}, ${max}]`;
      },
      { message },
    )
    .toBe("in range");
};

/** Opens the DM area on whatever map it picks (the last loaded one, else the active one). */
export const openDm = async (page: Page) => {
  await page.goto("/dm");
  await expect(page.locator("canvas").first()).toBeVisible();
};

/** Opens the DM area on the given map. Pins that map for reloads of this page too. */
export const openDmMap = async (page: Page, mapId: string) => {
  await page.addInitScript((id) => {
    window.localStorage.setItem("loadedMapId", JSON.stringify(id));
  }, mapId);
  await page.goto("/dm");
  await expect(page.locator("canvas").first()).toBeVisible();
};

export const openPlayerMap = async (page: Page) => {
  await page.goto("/");
  await expect(page.locator("canvas").first()).toBeVisible();
};

export const selectDmTool = (page: Page, tool: string) =>
  page.getByText(tool, { exact: true }).click();

export const shroudAll = async (page: Page) => {
  await page.getByText("Shroud All", { exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
};

export const dragOnMap = async (
  page: Page,
  map: MapSize,
  from: ImagePoint,
  to: ImagePoint,
  options: { button?: "left" | "right" } = {},
) => {
  const start = await imageToScreen(page, map, from);
  const end = await imageToScreen(page, map, to);
  await page.mouse.move(...start);
  await page.mouse.down(options);
  await page.mouse.move((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, {
    steps: 8,
  });
  await page.mouse.move(...end, { steps: 8 });
  await page.mouse.up(options);
};

export const clickOnMap = async (
  page: Page,
  map: MapSize,
  point: ImagePoint,
  options: { button?: "left" | "right" } = {},
) => {
  const [x, y] = await imageToScreen(page, map, point);
  await page.mouse.click(x, y, options);
};

export const uploadMapViaLibrary = async (
  page: Page,
  filePath: string,
  title: string,
) => {
  await page.getByText("Map Library", { exact: true }).click();
  const fileChooser = page.waitForEvent("filechooser");
  await page.getByText("Create New Map", { exact: true }).click();
  await (await fileChooser).setFiles(filePath);
  const titleInput = page.getByRole("dialog").locator("input").last();
  await titleInput.fill(title);
  await page.getByRole("button", { name: "Create Map", exact: true }).click();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Load Map", exact: true }).click();
  await expect(page.getByText("Load Map", { exact: true })).toBeHidden();
};

export const loadMapViaLibrary = async (page: Page, title: string) => {
  await page.getByText("Map Library", { exact: true }).click();
  await page.getByText(title, { exact: true }).first().click();
  await page.getByRole("button", { name: "Load Map", exact: true }).click();
  await expect(page.getByText("Load Map", { exact: true })).toBeHidden();
};

/** Drags a file over the DM map and drops it on the import drop zone. */
export const dropFileForImport = async (
  page: Page,
  filePath: string,
  fileName: string,
  type: string,
) => {
  const dataTransfer = await page.evaluateHandle(
    ({ base64, fileName, type }) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes], fileName, { type }));
      return dataTransfer;
    },
    { base64: fs.readFileSync(filePath).toString("base64"), fileName, type },
  );
  await page.locator("canvas").first().dispatchEvent("dragenter", {
    dataTransfer,
  });
  await page
    .getByText("Import Map or Media Library Item")
    .dispatchEvent("drop", { dataTransfer });
};
