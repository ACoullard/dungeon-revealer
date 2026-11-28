import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Maps } from "./maps";
import { createResourceTaskProcessor } from "./util";

const fixtureDirectory = path.join(__dirname, "..", "e2e", "fixtures", "data");
const uploadImage = path.join(
  __dirname,
  "..",
  "e2e",
  "fixtures",
  "assets",
  "upload-map.png",
);
const mapA = "187a3ed1-2c29-419b-a79e-1d3f0fbe641e";

let dataDirectory: string;

const createMaps = () =>
  new Maps({ processTask: createResourceTaskProcessor(), dataDirectory });

/** Copies a file to a temporary location, since storing moves the file. */
const stageUpload = (extension: string) => {
  const filePath = path.join(dataDirectory, `upload.${extension}`);
  fs.copyFileSync(uploadImage, filePath);
  return filePath;
};

beforeEach(() => {
  dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-maps-"));
  fs.copySync(fixtureDirectory, dataDirectory);
});

afterEach(() => {
  fs.removeSync(dataDirectory);
});

describe("Maps", () => {
  it("loads the stored fog revisions", () => {
    const settingsPath = path.join(
      dataDirectory,
      "maps",
      mapA,
      "settings.json",
    );
    const settings = fs.readJsonSync(settingsPath);
    fs.writeJsonSync(settingsPath, {
      ...settings,
      fogProgressRevision: "progress-revision",
      fogLiveRevision: "live-revision",
    });

    const map = createMaps().get(mapA);

    expect(map).toMatchObject({
      fogProgressRevision: "progress-revision",
      fogLiveRevision: "live-revision",
    });
  });

  it("creates a map folder with the image and settings", async () => {
    const maps = createMaps();
    const map = await maps.createMap({
      title: "New map",
      filePath: stageUpload("png"),
      fileExtension: "png",
    });

    const folder = path.join(dataDirectory, "maps", map.id);
    expect(fs.existsSync(path.join(folder, "map.png"))).toBe(true);
    expect(fs.readJsonSync(path.join(folder, "settings.json"))).toMatchObject({
      id: map.id,
      title: "New map",
    });
    expect(createMaps().get(map.id)).toMatchObject({ title: "New map" });
  });

  it("replaces the map image and removes the previous one", async () => {
    const maps = createMaps();
    const folder = path.join(dataDirectory, "maps", mapA);
    expect(fs.existsSync(path.join(folder, "map.png"))).toBe(true);

    const map = await maps.updateMapImage(mapA, {
      filePath: stageUpload("jpg"),
      fileExtension: "jpg",
    });

    expect(map.mapPath).toBe("map.jpg");
    expect(fs.existsSync(path.join(folder, "map.jpg"))).toBe(true);
    expect(fs.existsSync(path.join(folder, "map.png"))).toBe(false);
  });
});
