import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { graphql } from "graphql";
import { Maps } from "./maps";
import { MapTiles } from "./map-tiles";
import { Settings } from "./settings";
import { initialize } from "./database";
import { schema } from "./graphql";
import type { ViewerRole } from "./auth";
import { createResourceTaskProcessor } from "./util";
import * as lib from "./token-bag-lib";

const fixtureDirectory = path.join(__dirname, "..", "e2e", "fixtures", "data");
const mapA = "187a3ed1-2c29-419b-a79e-1d3f0fbe641e";
const mapB = "59e838db-c4ce-435e-8318-d7ab569b142a";
const goblinToken = "a98aa9e9-e014-44fc-b530-4ff035d6cc58";
const hiddenToken = "e95842f3-741b-464e-9f76-3126431cf602";
const goblinNote = "ccfdd140-1102-46e4-9aa4-a3dec0b9f698";

let dataDirectory: string;
let deps: lib.TokenBagSyncDependencies & {
  session: { id: string; role: ViewerRole };
  invalidated: Array<string>;
};

const props: lib.TokenBagItemProps = {
  title: "Strahd",
  label: "S",
  color: "#880000",
  sizeInCells: 1,
  tokenImageId: null,
  notes: "Vampire",
  noteReferenceId: null,
  monsterId: null,
  isVisibleForPlayers: true,
  isMovableByPlayers: false,
  isLocked: false,
  numberCopies: false,
};

const reloadMaps = () =>
  new Maps({
    processTask: createResourceTaskProcessor(),
    dataDirectory,
    tiles: new MapTiles({ onTilesReady: () => {} }),
  });

const getToken = (maps: Maps, mapId: string, tokenId: string) => {
  const map = maps.get(mapId);
  if (!map) throw new Error("Map not found.");
  const token = lib
    .getMapView(deps, map)
    .tokens.find((token) => token.id === tokenId);
  if (!token) throw new Error("Token not found.");
  return token;
};

const readSettings = (mapId: string) =>
  fs.readJsonSync(path.join(dataDirectory, "maps", mapId, "settings.json"));

beforeEach(() => {
  dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-token-bag-"));
  fs.copySync(fixtureDirectory, dataDirectory);
  const invalidated: Array<string> = [];
  deps = {
    db: initialize({ dataPath: dataDirectory, databasePath: ":memory:" }),
    maps: reloadMaps(),
    liveQueryStore: {
      invalidate: async (keys) => {
        invalidated.push(...(typeof keys === "string" ? [keys] : keys));
      },
    },
    session: { id: "dm", role: "admin" },
    invalidated,
  };
});

afterEach(() => {
  deps.db.close();
  fs.removeSync(dataDirectory);
});

describe("templates", () => {
  it("copies a map token and places independent, numbered copies", async () => {
    const template = await lib.createTokenBagItem(deps, {
      kind: "template",
      source: { type: "mapToken", mapId: mapA, tokenId: goblinToken },
    });
    expect(template).toMatchObject({
      title: "Goblin",
      label: "Goblin",
      sizeInCells: 4.44,
      noteReferenceId: goblinNote,
    });
    expect(getToken(deps.maps, mapA, goblinToken).bagItemId).toBe(null);

    await lib.updateTokenBagItem(deps, {
      id: template.id,
      props: { ...template, numberCopies: true, notes: "HP 7" },
    });
    const first = await lib.placeTokenBagItem(deps, {
      id: template.id,
      mapId: mapA,
      x: 10,
      y: 20,
    });
    const second = await lib.placeTokenBagItem(deps, {
      id: template.id,
      mapId: mapA,
      x: 30,
      y: 40,
    });

    expect(getToken(deps.maps, mapA, first.mapTokenId)).toMatchObject({
      label: "Goblin 1",
      x: 10,
      y: 20,
      radius: 99.9,
      notes: "HP 7",
      reference: { type: "note", id: goblinNote },
      bagItemId: template.id,
    });
    expect(getToken(deps.maps, mapA, second.mapTokenId).label).toBe("Goblin 2");

    await lib.updateMapTokens(deps, {
      mapId: mapA,
      tokenIds: new Set([first.mapTokenId]),
      changes: { notes: "HP 2", label: "Boss" },
    });
    expect(getToken(deps.maps, mapA, second.mapTokenId)).toMatchObject({
      label: "Goblin 2",
      notes: "HP 7",
    });
    expect(lib.getTokenBagItemById(deps, template.id)?.notes).toBe("HP 7");
  });

  it("sizes copies by the grid of the map they are placed on", async () => {
    await deps.maps.updateMapSettings(mapB, {
      grid: {
        color: "red",
        offsetX: 0,
        offsetY: 0,
        columnWidth: 100,
        columnHeight: 100,
      },
    });
    const template = await lib.createTokenBagItem(deps, {
      kind: "template",
      source: { type: "props", props: { ...props, sizeInCells: 2 } },
    });
    const onA = await lib.placeTokenBagItem(deps, {
      id: template.id,
      mapId: mapA,
      x: 0,
      y: 0,
    });
    const onB = await lib.placeTokenBagItem(deps, {
      id: template.id,
      mapId: mapB,
      x: 0,
      y: 0,
    });
    expect(getToken(deps.maps, mapA, onA.mapTokenId).radius).toBe(45);
    expect(getToken(deps.maps, mapB, onB.mapTokenId).radius).toBe(90);
  });

  it("links copies to the compendium monster of the template", async () => {
    const template = await lib.createTokenBagItem(deps, {
      kind: "template",
      source: { type: "props", props: { ...props, monsterId: "goblin|mm" } },
    });
    const copy = await lib.placeTokenBagItem(deps, {
      id: template.id,
      mapId: mapA,
      x: 0,
      y: 0,
    });
    expect(getToken(deps.maps, mapA, copy.mapTokenId).monsterId).toBe(
      "goblin|mm",
    );
  });
});

describe("unique tokens", () => {
  const placeOnBothMaps = async () => {
    const item = await lib.createTokenBagItem(deps, {
      kind: "unique",
      source: { type: "props", props },
    });
    const onA = await lib.placeTokenBagItem(deps, {
      id: item.id,
      mapId: mapA,
      x: 1,
      y: 2,
    });
    const onB = await lib.placeTokenBagItem(deps, {
      id: item.id,
      mapId: mapB,
      x: 3,
      y: 4,
    });
    return { item, onA: onA.mapTokenId, onB: onB.mapTokenId };
  };

  it("syncs shared properties across maps but keeps layout per map", async () => {
    const { item, onA, onB } = await placeOnBothMaps();
    deps.invalidated.length = 0;

    await lib.updateMapTokens(deps, {
      mapId: mapA,
      tokenIds: new Set([onA]),
      changes: {
        label: "Count",
        notes: "Lord",
        monsterId: "vampire|mm",
        isLocked: true,
        radius: 70,
      },
    });

    expect(getToken(deps.maps, mapA, onA)).toMatchObject({
      label: "Count",
      notes: "Lord",
      isLocked: true,
      radius: 70,
    });
    expect(getToken(deps.maps, mapB, onB)).toMatchObject({
      label: "Count",
      notes: "Lord",
      monsterId: "vampire|mm",
      isLocked: false,
      radius: 67.5,
      x: 3,
    });
    expect(lib.getTokenBagItemById(deps, item.id)).toMatchObject({
      label: "Count",
      notes: "Lord",
      isLocked: false,
    });
    expect(deps.invalidated).toEqual(
      expect.arrayContaining([
        `Map:${mapA}`,
        `Map:${mapB}`,
        lib.TOKEN_BAG_ITEMS_QUERY_KEY,
      ]),
    );
    expect(getToken(reloadMaps(), mapB, onB).label).toBe("Count");
  });

  it("stores the shared properties only in the bag item", async () => {
    const { item, onB } = await placeOnBothMaps();
    const settings = readSettings(mapB);
    expect(settings.tokens).toEqual([]);
    expect(settings.placements).toEqual([
      {
        id: onB,
        bagItemId: item.id,
        x: 3,
        y: 4,
        radius: 67.5,
        rotation: 0,
        isVisibleForPlayers: true,
        isMovableByPlayers: false,
        isLocked: false,
      },
    ]);
    expect(getToken(reloadMaps(), mapB, onB)).toMatchObject({
      label: "S",
      notes: "Vampire",
      bagItemId: item.id,
    });
  });

  it("pushes edits of the bag item to every map", async () => {
    const { item, onA, onB } = await placeOnBothMaps();
    await lib.updateTokenBagItem(deps, {
      id: item.id,
      props: { ...props, color: "#000000", noteReferenceId: goblinNote },
    });
    for (const [mapId, tokenId] of [
      [mapA, onA],
      [mapB, onB],
    ]) {
      expect(getToken(deps.maps, mapId, tokenId)).toMatchObject({
        color: "#000000",
        reference: { type: "note", id: goblinNote },
      });
    }
  });

  it("is placed at most once per map", async () => {
    const { item, onA } = await placeOnBothMaps();
    const again = await lib.placeTokenBagItem(deps, {
      id: item.id,
      mapId: mapA,
      x: 50,
      y: 60,
    });
    expect(again.mapTokenId).toBe(onA);
    expect(lib.getPlacements(deps, item.id)).toHaveLength(2);
    expect(getToken(deps.maps, mapA, onA)).toMatchObject({ x: 50, y: 60 });
  });

  it("links the map token it is created from", async () => {
    const item = await lib.createTokenBagItem(deps, {
      kind: "unique",
      source: { type: "mapToken", mapId: mapA, tokenId: goblinToken },
    });
    expect(getToken(deps.maps, mapA, goblinToken)).toMatchObject({
      bagItemId: item.id,
      label: "Goblin",
      radius: 100,
    });
    expect(
      readSettings(mapA).tokens.map((token: { id: string }) => token.id),
    ).not.toContain(goblinToken);
    await expect(
      lib.createTokenBagItem(deps, {
        kind: "unique",
        source: { type: "mapToken", mapId: mapA, tokenId: goblinToken },
      }),
    ).rejects.toThrow();
  });

  it("moves, resizes and removes placements like tokens", async () => {
    const { onA } = await placeOnBothMaps();
    await deps.maps.moveTokens(mapA, [{ id: onA, x: 7, y: 8 }]);
    await deps.maps.updateToken(mapA, onA, { radius: 40, label: "Ignored" });
    expect(getToken(deps.maps, mapA, onA)).toMatchObject({
      x: 7,
      y: 8,
      radius: 40,
      label: "S",
    });
    await deps.maps.removeTokensById(mapA, new Set([onA]));
    expect(deps.maps.get(mapA)?.placements).toEqual([]);
  });

  it("leaves tokens with their properties when unlinked or deleted", async () => {
    const { item, onA, onB } = await placeOnBothMaps();
    await lib.unlinkMapToken(deps, { mapId: mapA, tokenId: onA });
    await lib.updateTokenBagItem(deps, {
      id: item.id,
      props: { ...props, label: "Changed" },
    });
    expect(getToken(deps.maps, mapA, onA)).toMatchObject({
      label: "S",
      bagItemId: null,
    });

    await lib.deleteTokenBagItem(deps, { id: item.id });
    expect(getToken(deps.maps, mapB, onB)).toMatchObject({
      label: "Changed",
      bagItemId: null,
    });
    expect(lib.getTokenBagItemById(deps, item.id)).toBe(null);
  });

  it("applies multi-selection edits of shared properties to the bag", async () => {
    const { item, onA, onB } = await placeOnBothMaps();
    await lib.updateMapTokens(deps, {
      mapId: mapA,
      tokenIds: new Set([onA, goblinToken]),
      changes: { color: "#123456", isVisibleForPlayers: false },
    });
    expect(getToken(deps.maps, mapA, goblinToken).color).toBe("#123456");
    expect(getToken(deps.maps, mapB, onB)).toMatchObject({
      color: "#123456",
      isVisibleForPlayers: true,
    });
    expect(lib.getTokenBagItemById(deps, item.id)?.color).toBe("#123456");
  });
});

describe("access", () => {
  it("is limited to the DM", async () => {
    deps.session.role = "user";
    expect(() => lib.getTokenBagItems(deps, { titleFilter: null })).toThrow();
    await expect(
      lib.createTokenBagItem(deps, {
        kind: "template",
        source: { type: "props", props },
      }),
    ).rejects.toThrow();
  });

  it("hides the Token Bag link of map tokens from players", async () => {
    await lib.createTokenBagItem(deps, {
      kind: "unique",
      source: { type: "mapToken", mapId: mapA, tokenId: goblinToken },
    });
    const queryLink = async (role: ViewerRole) => {
      const result = await graphql({
        schema,
        source: `{ activeMap { tokens { id tokenBagItem { title kind } } } }`,
        contextValue: {
          ...deps,
          session: { id: "test", role },
          settings: new Settings({ dataDirectory }),
        },
      });
      expect(result.errors).toBeUndefined();
      const { tokens } = (
        result.data as {
          activeMap: {
            tokens: Array<{ id: string; tokenBagItem: unknown }>;
          };
        }
      ).activeMap;
      return tokens.find((token) => token.id === goblinToken)?.tokenBagItem;
    };
    expect(await queryLink("admin")).toEqual({
      title: "Goblin",
      kind: "UNIQUE",
    });
    expect(await queryLink("user")).toBe(null);
  });

  it("shows players only the visible placements, without DM fields", async () => {
    for (const tokenId of [goblinToken, hiddenToken]) {
      await lib.createTokenBagItem(deps, {
        kind: "unique",
        source: { type: "mapToken", mapId: mapA, tokenId },
      });
    }
    const result = await graphql({
      schema,
      source: `{ activeMap { tokens { id label notes } } }`,
      contextValue: {
        ...deps,
        session: { id: "test", role: "user" },
        settings: new Settings({ dataDirectory }),
      },
    });
    const { tokens } = (
      result.data as {
        activeMap: { tokens: Array<{ id: string; notes: unknown }> };
      }
    ).activeMap;
    expect(tokens.map((token) => token.id)).toContain(goblinToken);
    expect(tokens.map((token) => token.id)).not.toContain(hiddenToken);
    expect(tokens.every((token) => token.notes === null)).toBe(true);
  });
});
