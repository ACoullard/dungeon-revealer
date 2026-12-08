import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import request from "supertest";
import type { Server } from "http";
import type { Server as SocketIOServer } from "socket.io";
import type { DatabaseSync } from "node:sqlite";
import { bootstrapServer } from "./server";
import type { Maps } from "./maps";
import { getEnv } from "./env";
import { createTokenBagItem } from "./token-bag-db";

const fixtureDirectory = path.join(__dirname, "..", "e2e", "fixtures", "data");
const mapA = "187a3ed1-2c29-419b-a79e-1d3f0fbe641e";
const mapB = "59e838db-c4ce-435e-8318-d7ab569b142a";
const goblinToken = "a98aa9e9-e014-44fc-b530-4ff035d6cc58";
const hiddenToken = "e95842f3-741b-464e-9f76-3126431cf602";
const png = fs.readFileSync(
  path.join(__dirname, "..", "e2e", "fixtures", "assets", "upload-map.png"),
);

type TestServer = {
  httpServer: Server;
  io: SocketIOServer;
  db: DatabaseSync;
  maps: Maps;
  directory: string;
};

const startServer = async (
  passwords: { DM_PASSWORD?: string; PC_PASSWORD?: string } = {},
): Promise<TestServer> => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-routes-"));
  const dataDirectory = path.join(directory, "data");
  const publicDirectory = path.join(directory, "public");
  fs.copySync(fixtureDirectory, dataDirectory);
  fs.mkdirSync(path.join(publicDirectory, "images", "icons"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(publicDirectory, "index.html"),
    '<html><head><base href="/" /></head></html>',
  );
  fs.writeFileSync(
    path.join(publicDirectory, "images", "icons", "favicon.ico"),
    "",
  );

  const env = {
    ...getEnv({ DATA_DIRECTORY: dataDirectory }),
    PUBLIC_PATH: publicDirectory,
    DM_PASSWORD: passwords.DM_PASSWORD ?? null,
    PC_PASSWORD: passwords.PC_PASSWORD ?? null,
  };
  const { httpServer, io, db, maps } = await bootstrapServer(env);
  return { httpServer, io, db, maps, directory };
};

const stopServer = async ({ io, db, directory }: TestServer) => {
  await new Promise<void>((resolve) => io.close(() => resolve()));
  db.close();
  fs.removeSync(directory);
};

describe("map routes", () => {
  let server: TestServer;
  beforeEach(async () => {
    server = await startServer();
  });
  afterEach(async () => {
    await stopServer(server);
  });

  it("lists the stored maps and the active map", async () => {
    const response = await request(server.httpServer).get("/api/map");
    expect(response.status).toBe(200);
    expect(response.body.data.currentMapId).toBe(mapA);
    expect(
      response.body.data.maps.map((map: { id: string }) => map.id).sort(),
    ).toEqual([mapA, mapB].sort());
  });

  it("serves map and fog images", async () => {
    const app = request(server.httpServer);
    expect((await app.get(`/api/map/${mapA}/map`)).status).toBe(200);
    expect((await app.get(`/api/map/${mapA}/fog`)).status).toBe(200);
    expect((await app.get(`/api/map/${mapA}/fog-live`)).status).toBe(200);
    expect((await app.get(`/api/map/${mapB}/fog-live`)).body.error.code).toBe(
      "ERR_MAP_NO_FOG",
    );
    expect((await app.get(`/api/map/unknown/map`)).body.error.code).toBe(
      "ERR_MAP_DOES_NOT_EXIST",
    );
  });

  it("stores uploaded fog progress", async () => {
    const app = request(server.httpServer);
    const before = (await app.get(`/api/map/${mapB}`)).body.data;
    const response = await app
      .post(`/api/map/${mapB}/fog`)
      .attach("image", png, "fog.png");
    expect(response.status).toBe(200);
    expect(response.body.data.fogProgressRevision).not.toBe(
      before.fogProgressRevision,
    );
    const fog = await app.get(`/api/map/${mapB}/fog`);
    expect(fog.status).toBe(200);
    expect(Buffer.compare(fog.body, png)).toBe(0);
  });

  it("rejects fog uploads without a file", async () => {
    const response = await request(server.httpServer)
      .post(`/api/map/${mapB}/fog`)
      .field("nothing", "here");
    expect(response.status).toBe(422);
  });

  it("makes a map active when its fog is sent to players", async () => {
    const app = request(server.httpServer);
    const response = await app
      .post(`/api/map/${mapB}/send`)
      .attach("image", png, "fog.png");
    expect(response.status).toBe(200);
    expect((await app.get("/api/map")).body.data.currentMapId).toBe(mapB);
    expect((await app.get(`/api/map/${mapB}/fog-live`)).status).toBe(200);
  });

  it("sets the active map", async () => {
    const app = request(server.httpServer);
    await app.post("/api/active-map").send({ mapId: mapB }).expect(200);
    expect((await app.get("/api/active-map")).body.data.activeMap.id).toBe(
      mapB,
    );
  });

  it("updates tokens", async () => {
    const app = request(server.httpServer);
    const response = await app
      .patch(`/api/map/${mapA}/token/${goblinToken}`)
      .send({ x: 10, y: 20, label: "Moved", notes: "HP 7/12" });
    expect(response.status).toBe(200);
    const token = (await app.get(`/api/map/${mapA}`)).body.data.tokens.find(
      (token: { id: string }) => token.id === goblinToken,
    );
    expect(token).toMatchObject({
      x: 10,
      y: 20,
      label: "Moved",
      notes: "HP 7/12",
    });
    expect(
      (await app.patch(`/api/map/${mapA}/token/unknown`).send({ x: 1 })).status,
    ).toBe(404);
  });

  it("syncs DM edits of unique tokens to their other maps", async () => {
    const bagItemId = createTokenBagItem(server, {
      kind: "unique",
      props: {
        title: "Goblin",
        label: "Goblin",
        color: "red",
        sizeInCells: 1,
        tokenImageId: null,
        notes: "",
        noteReferenceId: null,
        monsterId: null,
        isVisibleForPlayers: true,
        isMovableByPlayers: false,
        isLocked: false,
        numberCopies: false,
      },
    });
    await server.maps.replaceTokenWithPlacement(mapA, goblinToken, bagItemId);
    const onB = await server.maps.addPlacement(mapB, {
      bagItemId,
      x: 0,
      y: 0,
      radius: 50,
      rotation: 0,
      isVisibleForPlayers: true,
      isMovableByPlayers: false,
      isLocked: false,
    });

    const app = request(server.httpServer);
    await app
      .patch(`/api/map/${mapA}/token/${goblinToken}`)
      .send({ label: "Strahd", isLocked: true })
      .expect(200);
    const tokenOnB = (await app.get(`/api/map/${mapB}`)).body.data.tokens.find(
      (token: { id: string }) => token.id === onB.id,
    );
    expect(tokenOnB).toMatchObject({ label: "Strahd", isLocked: false });
  });

  it("only accepts file uploads that were requested", async () => {
    const response = await request(server.httpServer)
      .put("/files/map-image/not-requested.png")
      .send(png);
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

/** Requests the map image and waits until its tiles are generated. */
const waitForTiles = async (maps: Maps, mapId: string) => {
  for (;;) {
    const image = await maps.getMapImage(maps.get(mapId)!);
    if (image?.tiles) return image;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

describe("map tiles", () => {
  let server: TestServer;
  beforeAll(async () => {
    server = await startServer({
      DM_PASSWORD: "dm-secret",
      PC_PASSWORD: "pc-secret",
    });
  });
  afterAll(async () => {
    await stopServer(server);
  });

  it("serves tiles to players with long-lived caching", async () => {
    const { version } = await waitForTiles(server.maps, mapA);
    const app = request(server.httpServer);
    const url = `/api/map/${mapA}/tiles/${version}/2/0_0.webp`;

    expect((await app.get(url)).status).toBe(401);
    const tile = await app
      .get(url)
      .set({ Authorization: "Bearer pc-secret" })
      .buffer(true);
    expect(tile.status).toBe(200);
    expect(tile.headers["content-type"]).toBe("image/webp");
    expect(tile.headers["cache-control"]).toBe(
      "private, max-age=31536000, immutable",
    );
  });

  it("rejects unknown tiles and paths outside the tile directory", async () => {
    const { version } = await waitForTiles(server.maps, mapA);
    const app = request(server.httpServer);
    const get = (path: string) =>
      app.get(path).set({ Authorization: "Bearer pc-secret" });

    expect(
      (await get(`/api/map/${mapA}/tiles/${version}/2/9_9.webp`)).status,
    ).toBe(404);
    expect(
      (await get(`/api/map/${mapA}/tiles/${version}/2/..%2F..%2Fmanifest.json`))
        .status,
    ).toBe(404);
    expect(
      (await get(`/api/map/${mapA}/tiles/..%2F..%2F/2/0_0.webp`)).status,
    ).toBe(404);
    expect(
      (await get(`/api/map/unknown/tiles/${version}/2/0_0.webp`)).status,
    ).toBe(404);
  });
});

describe("note import", () => {
  let server: TestServer;
  beforeEach(async () => {
    server = await startServer();
  });
  afterEach(async () => {
    await stopServer(server);
  });

  /** The import route streams one JSON progress report per line. */
  const lastReport = (body: string) => {
    const lines = body.trim().split("\n");
    return JSON.parse(lines[lines.length - 1]);
  };

  it("imports the markdown notes of a zip archive", async () => {
    const response = await request(server.httpServer)
      .post("/api/notes/import")
      .attach(
        "file",
        path.join(
          __dirname,
          "..",
          "e2e",
          "fixtures",
          "assets",
          "notes-import.zip",
        ),
      )
      .buffer(true)
      .parse((res, done) => {
        let body = "";
        res.on("data", (chunk: Buffer) => (body += chunk.toString()));
        res.on("end", () => done(null, body));
      });
    expect(response.status).toBe(200);
    expect(lastReport(response.body)).toMatchObject({
      amountOfImportedRecords: 2,
      amountOfFailedRecords: 1,
    });
    const titles = server.db
      .prepare(
        `SELECT "title" FROM "notes" WHERE "id" IN ('imported-first', 'imported-second') ORDER BY "title"`,
      )
      .all();
    expect(titles.map((row) => row.title)).toEqual([
      "Imported First",
      "Imported Second",
    ]);
  });

  it("imports a single markdown note", async () => {
    const note =
      "---\nid: imported-single\ntitle: Imported Single\nis_entry_point: false\n---\n\nHello.\n";
    const response = await request(server.httpServer)
      .post("/api/notes/import")
      .attach("file", Buffer.from(note), "single.md")
      .buffer(true)
      .parse((res, done) => {
        let body = "";
        res.on("data", (chunk: Buffer) => (body += chunk.toString()));
        res.on("end", () => done(null, body));
      });
    expect(lastReport(response.body)).toMatchObject({
      amountOfImportedRecords: 1,
      amountOfFailedRecords: 0,
    });
  });
});

describe("authorization", () => {
  let server: TestServer;
  beforeAll(async () => {
    server = await startServer({
      DM_PASSWORD: "dm-secret",
      PC_PASSWORD: "pc-secret",
    });
  });
  afterAll(async () => {
    await stopServer(server);
  });

  const as = (password: string) => ({ Authorization: `Bearer ${password}` });

  it("reports the role for a password", async () => {
    const app = request(server.httpServer);
    expect((await app.get("/api/auth")).body.data.role).toBe(null);
    expect(
      (await app.get("/api/auth").set(as("pc-secret"))).body.data.role,
    ).toBe("PC");
    expect(
      (await app.get("/api/auth").set(as("dm-secret"))).body.data.role,
    ).toBe("DM");
  });

  it("requires the player role for player routes", async () => {
    const app = request(server.httpServer);
    expect((await app.get("/api/map")).status).toBe(401);
    expect((await app.get("/api/map").set(as("pc-secret"))).status).toBe(200);
    expect(
      (
        await app
          .get(`/api/map/${mapA}/map`)
          .query({ authorization: "pc-secret" })
      ).status,
    ).toBe(200);
  });

  it("requires the DM role for DM routes", async () => {
    const app = request(server.httpServer);
    expect(
      (await app.get(`/api/map/${mapA}`).set(as("pc-secret"))).status,
    ).toBe(401);
    expect(
      (await app.get(`/api/map/${mapA}`).set(as("dm-secret"))).status,
    ).toBe(200);
    expect(
      (
        await app
          .post(`/api/map/${mapA}/fog`)
          .set(as("pc-secret"))
          .attach("image", png, "fog.png")
      ).status,
    ).toBe(401);
  });

  it("lets only the DM manage the media library", async () => {
    const app = request(server.httpServer);
    const upload = await app
      .post("/api/images")
      .set(as("dm-secret"))
      .attach("image", png, "handout.png");
    expect(upload.status).toBe(200);
    const id = upload.body.data.item.id;

    expect((await app.get("/api/images").set(as("pc-secret"))).status).toBe(
      401,
    );
    expect(
      (
        await app
          .patch(`/api/images/${id}`)
          .set(as("pc-secret"))
          .send({ title: "renamed" })
      ).status,
    ).toBe(401);
    expect(
      (await app.delete(`/api/images/${id}`).set(as("pc-secret"))).status,
    ).toBe(401);

    // Shared images are embedded with plain <img> tags, which cannot send credentials.
    expect((await app.get(`/api/images/${id}`)).status).toBe(200);

    const list = await app.get("/api/images").set(as("dm-secret"));
    expect(
      list.body.data.list.map((item: { id: string }) => item.id),
    ).toContain(id);
    await app
      .patch(`/api/images/${id}`)
      .set(as("dm-secret"))
      .send({ title: "renamed" })
      .expect(200);
    await app.delete(`/api/images/${id}`).set(as("dm-secret")).expect(200);
    expect((await app.get(`/api/images/${id}`)).status).toBe(404);
  });

  it("lets players move only unlocked tokens that are movable by players", async () => {
    const app = request(server.httpServer);
    const moved = await app
      .patch(`/api/map/${mapA}/token/${goblinToken}`)
      .set(as("pc-secret"))
      .send({
        x: 5,
        y: 6,
        label: "Renamed by a player",
        notes: "By a player",
        monsterId: "dragon|mm",
      });
    expect(moved.status).toBe(200);
    expect(moved.body.data.map.tokens[0]).not.toHaveProperty("notes");
    const goblin = (
      await app.get(`/api/map/${mapA}`).set(as("dm-secret"))
    ).body.data.tokens.find(
      (token: { id: string }) => token.id === goblinToken,
    );
    expect(goblin).toMatchObject({
      x: 5,
      y: 6,
      label: "Goblin",
      notes: "",
      monsterId: null,
    });

    const lockedToken = "f1d431b9-824c-45a2-83f0-32c6d89f210e";
    await app
      .patch(`/api/map/${mapA}/token/${lockedToken}`)
      .set(as("pc-secret"))
      .send({ x: 1, y: 1 })
      .expect(200);
    const locked = (
      await app.get(`/api/map/${mapA}`).set(as("dm-secret"))
    ).body.data.tokens.find(
      (token: { id: string }) => token.id === lockedToken,
    );
    expect(locked.x).not.toBe(1);

    expect(
      (
        await app
          .patch(`/api/map/${mapA}/token/${hiddenToken}`)
          .set(as("pc-secret"))
          .send({ x: 1, y: 1 })
      ).status,
    ).toBe(404);
  });

  it("shows players neither hidden tokens nor DM notes and monster links", async () => {
    const app = request(server.httpServer);
    await app
      .patch(`/api/map/${mapA}/token/${goblinToken}`)
      .set(as("dm-secret"))
      .send({ notes: "HP 7/12", monsterId: "goblin|mm" })
      .expect(200);
    type Token = { id: string; notes?: string };
    const tokenIds = (tokens: Array<Token>) => tokens.map((token) => token.id);

    const listed = (await app.get("/api/map").set(as("pc-secret"))).body.data
      .maps;
    const listedTokens: Array<Token> = listed.find(
      (map: { id: string }) => map.id === mapA,
    ).tokens;
    const { activeMap } = (
      await app.get("/api/active-map").set(as("pc-secret"))
    ).body.data;
    for (const tokens of [listedTokens, activeMap.tokens as Array<Token>]) {
      expect(tokenIds(tokens)).toContain(goblinToken);
      expect(tokenIds(tokens)).not.toContain(hiddenToken);
      expect(tokens.some((token) => "notes" in token)).toBe(false);
      expect(tokens.some((token) => "monsterId" in token)).toBe(false);
      expect(tokens.some((token) => "bagItemId" in token)).toBe(false);
    }

    const dmActiveMap = (await app.get("/api/active-map").set(as("dm-secret")))
      .body.data.activeMap;
    expect(tokenIds(dmActiveMap.tokens)).toContain(hiddenToken);
    expect(
      dmActiveMap.tokens.find((token: Token) => token.id === goblinToken),
    ).toMatchObject({ notes: "HP 7/12", monsterId: "goblin|mm" });
  });
});
