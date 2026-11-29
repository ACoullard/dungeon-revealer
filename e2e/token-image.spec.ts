import * as fs from "fs";
import { expect, test } from "@playwright/test";
import { findMapByTitle, getMap, uniqueTitle } from "./support/api";
import { uploadMapImage as image } from "./support/fixture";
import { imageToScreen, openDm, uploadMapViaLibrary } from "./support/map";

test("dropping an image on the map adds a token with the cropped image", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("token-image");
  await openDm(page);
  await uploadMapViaLibrary(page, image.filePath, title);
  const { id: mapId } = await findMapByTitle(request, title);

  const [clientX, clientY] = await imageToScreen(page, image, [800, 600]);
  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(
      new File([bytes], "portrait.png", { type: "image/png" }),
    );
    return dataTransfer;
  }, fs.readFileSync(image.filePath).toString("base64"));
  await page
    .locator("canvas")
    .first()
    .dispatchEvent("drop", { dataTransfer, clientX, clientY });

  const cropper = page.getByRole("dialog", { name: "Token Image" });
  await expect(cropper.getByLabel("Title")).toHaveValue("portrait");
  await cropper.getByRole("button", { name: "Confirm" }).click();
  await expect(cropper).toBeHidden();

  await expect
    .poll(async () => {
      const [token] = (await getMap(request, mapId)).tokens;
      return token?.tokenImageId ?? null;
    })
    .not.toBeNull();
});
