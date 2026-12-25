import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { graphql } from "graphql";
import { Maps, toPlayerMap } from "./maps";
import { MapTiles } from "./map-tiles";
import { Settings } from "./settings";
import { schema } from "./graphql";
import type { ViewerRole } from "./auth";
import { createResourceTaskProcessor } from "./util";
import { mapUpdateDisplayView } from "./map-lib";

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
const goblinToken = "a98aa9e9-e014-44fc-b530-4ff035d6cc58";
const hiddenToken = "e95842f3-741b-464e-9f76-3126431cf602";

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

  it("moves several tokens and stores their positions", async () => {
    const goblin = "a98aa9e9-e014-44fc-b530-4ff035d6cc58";
    const hidden = "e95842f3-741b-464e-9f76-3126431cf602";
    const orc = "a66c13e5-e3de-43e8-89a3-01fa7eee0e5d";
    const maps = createMaps();
    const orcBefore = maps.get(mapA)!.tokens.find(({ id }) => id === orc);

    await maps.moveTokens(mapA, [
      { id: goblin, x: 10, y: 20 },
      { id: hidden, x: 30, y: 40 },
    ]);

    const tokens = createMaps().get(mapA)!.tokens;
    expect(tokens.find(({ id }) => id === goblin)).toMatchObject({
      x: 10,
      y: 20,
      label: "Goblin",
    });
    expect(tokens.find(({ id }) => id === hidden)).toMatchObject({
      x: 30,
      y: 40,
    });
    expect(tokens.find(({ id }) => id === orc)).toEqual(orcBefore);
  });

  it("reports unreadable map images", async () => {
    const maps = createMaps();
    fs.writeFileSync(
      path.join(dataDirectory, "maps", mapA, "map.png"),
      "not an image",
    );
    expect(await maps.getMapImage(maps.get(mapA)!)).toBe(null);
  });

  it("defaults the notes of tokens stored without them", () => {
    const tokens = createMaps().get(mapA)!.tokens;
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.every((token) => token.notes === "")).toBe(true);
  });

  it("loads tokens stored without a Token Bag link as unlinked", () => {
    const tokens = createMaps().get(mapA)!.tokens;
    expect(tokens.every((token) => token.bagItemId === null)).toBe(true);
  });

  it("stores token notes", async () => {
    await createMaps().updateToken(mapA, goblinToken, { notes: "HP 7/12" });
    const goblin = createMaps()
      .get(mapA)!
      .tokens.find((token) => token.id === goblinToken);
    expect(goblin).toMatchObject({ label: "Goblin", notes: "HP 7/12" });
  });

  it("stores the notes of added tokens", async () => {
    await createMaps().addTokens(mapA, [
      { label: "Copy", notes: "HP 3/12" },
      { label: "Blank" },
    ]);
    const tokens = createMaps().get(mapA)!.tokens;
    expect(tokens.find((token) => token.label === "Copy")?.notes).toBe(
      "HP 3/12",
    );
    expect(tokens.find((token) => token.label === "Blank")?.notes).toBe("");
  });

  it("removes hidden tokens and notes from the player view of a map", async () => {
    const maps = createMaps();
    await maps.updateToken(mapA, goblinToken, { notes: "HP 7/12" });
    const tokens = toPlayerMap(maps.get(mapA)!).tokens;
    expect(tokens.map((token) => token.id)).toContain(goblinToken);
    expect(tokens.map((token) => token.id)).not.toContain(hiddenToken);
    expect(tokens.every((token) => !("notes" in token))).toBe(true);
    expect(tokens.every((token) => !("bagItemId" in token))).toBe(true);
    expect(
      maps.get(mapA)!.tokens.find((token) => token.id === goblinToken)?.notes,
    ).toBe("HP 7/12");
  });
});

describe("Token monster links", () => {
  it("default to no monster", () => {
    expect(
      createMaps()
        .get(mapA)!
        .tokens.every((token) => token.monsterId === null),
    ).toBe(true);
  });

  it("are stored for single, added and several tokens", async () => {
    const maps = createMaps();
    await maps.updateToken(mapA, goblinToken, { monsterId: "goblin|mm" });
    await maps.addTokens(mapA, [{ label: "Copy", monsterId: "orc|mm" }]);
    await maps.updateTokens(mapA, new Set([hiddenToken]), {
      label: "Ogre",
      radius: 45,
      monsterId: "ogre|mm",
    });
    const tokens = createMaps().get(mapA)!.tokens;
    const find = (id: string) => tokens.find((token) => token.id === id);
    expect(find(goblinToken)?.monsterId).toBe("goblin|mm");
    expect(tokens.find((token) => token.label === "Copy")?.monsterId).toBe(
      "orc|mm",
    );
    expect(find(hiddenToken)).toMatchObject({
      label: "Ogre",
      radius: 45,
      monsterId: "ogre|mm",
    });
  });

  it("are removed from the player view of a map", async () => {
    const maps = createMaps();
    await maps.updateToken(mapA, goblinToken, { monsterId: "goblin|mm" });
    expect(
      toPlayerMap(maps.get(mapA)!).tokens.every(
        (token) => !("monsterId" in token),
      ),
    ).toBe(true);
  });
});

describe("MapToken.notes", () => {
  const queryTokenNotes = async (role: ViewerRole) => {
    const maps = createMaps();
    await maps.updateToken(mapA, goblinToken, {
      notes: "HP 7/12",
      monsterId: "goblin|mm",
    });
    const result = await graphql({
      schema,
      source: `{ activeMap { tokens { id notes monsterId } } }`,
      contextValue: {
        session: { id: "test", role },
        maps,
        settings: new Settings({ dataDirectory }),
      },
    });
    expect(result.errors).toBeUndefined();
    const { tokens } = (
      result.data as {
        activeMap: {
          tokens: Array<{
            id: string;
            notes: string | null;
            monsterId: string | null;
          }>;
        };
      }
    ).activeMap;
    const token = tokens.find((token) => token.id === goblinToken);
    return { notes: token?.notes, monsterId: token?.monsterId };
  };

  it("are visible to the DM, with the monster link", async () => {
    expect(await queryTokenNotes("admin")).toEqual({
      notes: "HP 7/12",
      monsterId: "goblin|mm",
    });
  });

  it("are hidden from players, with the monster link", async () => {
    expect(await queryTokenNotes("user")).toEqual({
      notes: null,
      monsterId: null,
    });
  });
});

describe("Map.displayView", () => {
  const view = { x: 100, y: 50, width: 800, height: 450 };

  const createDeps = (role: ViewerRole) => ({
    session: { id: "test", role },
    maps: createMaps(),
    settings: new Settings({ dataDirectory }),
    liveQueryStore: { invalidate: vi.fn(async () => {}) },
  });

  it("is null for maps stored without one", () => {
    expect(createMaps().get(mapA)?.displayView).toBe(null);
  });

  it("ignores invalid stored views", () => {
    const settingsPath = path.join(
      dataDirectory,
      "maps",
      mapA,
      "settings.json",
    );
    fs.writeJsonSync(settingsPath, {
      ...fs.readJsonSync(settingsPath),
      displayView: { x: 0, y: 0, width: 0, height: 10 },
    });
    expect(createMaps().get(mapA)?.displayView).toBe(null);
  });

  it("is stored by the DM and survives a reload", async () => {
    const deps = createDeps("admin");
    await mapUpdateDisplayView(deps, { mapId: mapA, view });

    expect(deps.liveQueryStore.invalidate).toHaveBeenCalledWith([
      `Map:${mapA}`,
    ]);
    expect(createMaps().get(mapA)?.displayView).toEqual(view);
  });

  it("cannot be changed by players", async () => {
    await expect(
      mapUpdateDisplayView(createDeps("user"), { mapId: mapA, view }),
    ).rejects.toThrow("Insufficient permissions.");
  });

  it("is visible to players", async () => {
    const deps = createDeps("admin");
    await mapUpdateDisplayView(deps, { mapId: mapA, view });
    const result = await graphql({
      schema,
      source: `{ activeMap { displayView { x y width height } } }`,
      contextValue: { ...deps, session: { id: "test", role: "user" } },
    });
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({ activeMap: { displayView: view } });
  });
});
