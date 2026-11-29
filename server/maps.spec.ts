import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Maps } from "./maps";
import { MapTiles } from "./map-tiles";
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

const createMaps = (onTilesReady: (mapId: string) => void = () => {}) =>
  new Maps({
    processTask: createResourceTaskProcessor(),
    dataDirectory,
    tiles: new MapTiles({ onTilesReady }),
  });

/** Copies a file to a temporary location, since storing moves the file. */
const stageUpload = () => {
  const filePath = path.join(dataDirectory, "upload.png");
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
      filePath: stageUpload(),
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

  it("generates tiles for map images", async () => {
    const tilesReady = Promise.withResolvers<string>();
    const maps = createMaps((mapId) => tilesReady.resolve(mapId));
    const folder = path.join(dataDirectory, "maps", mapA);

    expect((await maps.getMapImage(maps.get(mapA)!))?.tiles).toBe(null);
    expect(await tilesReady.promise).toBe(mapA);
    const original = await maps.getMapImage(maps.get(mapA)!);
    expect(original).toMatchObject({
      width: 1600,
      height: 1200,
      tiles: {
        width: 1600,
        height: 1200,
        tileSize: 512,
        overlap: 1,
        minLevel: 0,
        maxLevel: 2,
        format: "webp",
      },
    });
    const tileFolder = path.join(folder, "tiles", original!.version);
    expect(
      fs.existsSync(path.join(tileFolder, "image_files", "2", "3_2.webp")),
    ).toBe(true);
    expect(
      fs.existsSync(path.join(tileFolder, "image_files", "0", "0_0.webp")),
    ).toBe(true);
    expect(
      fs.existsSync(path.join(tileFolder, "image_files", "0", "1_0.webp")),
    ).toBe(false);
  });

  it("reuses tiles generated earlier", async () => {
    const tilesReady = Promise.withResolvers<string>();
    const first = createMaps((mapId) => tilesReady.resolve(mapId));
    await first.getMapImage(first.get(mapA)!);
    await tilesReady.promise;

    const onTilesReady = vi.fn();
    const second = createMaps(onTilesReady);
    const image = await second.getMapImage(second.get(mapA)!);
    expect(image?.tiles).toMatchObject({ maxLevel: 2 });
    expect(onTilesReady).not.toHaveBeenCalled();
  });

  it("reports unreadable map images", async () => {
    const maps = createMaps();
    fs.writeFileSync(
      path.join(dataDirectory, "maps", mapA, "map.png"),
      "not an image",
    );
    expect(await maps.getMapImage(maps.get(mapA)!)).toBe(null);
  });
});
