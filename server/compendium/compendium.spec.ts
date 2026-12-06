import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { graphql } from "graphql";
import type { DatabaseSync } from "node:sqlite";
import { initialize } from "../database";
import { schema } from "../graphql";
import type { ViewerRole } from "../auth";
import { buildDataset } from "./compendium-import";
import * as lib from "./compendium-lib";

const fixturePath = path.join(__dirname, "__fixtures__", "compendium_data");

let directory: string;
let db: DatabaseSync;

const deps = (role: ViewerRole = "admin") => ({
  db,
  session: { id: "test", role },
  compendiumPath: fixturePath,
  fileStoragePath: path.join(directory, "files"),
});

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-compendium-"));
  db = initialize({ dataPath: directory });
});

afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
  fs.removeSync(directory);
});

type Feature = { name: string; entries: string[] };

type ResolvedMonster = {
  str?: number;
  cr?: unknown;
  trait?: Feature[];
  action?: Feature[];
  skill?: Record<string, string>;
  spellcasting?: Array<{ will?: string[] }>;
  page?: number;
  system?: unknown;
  _copy?: unknown;
};

const findMonster = (
  dataset: Awaited<ReturnType<typeof buildDataset>>,
  id: string,
) => {
  const monster = dataset.monsters.find((monster) => monster.id === id);
  if (!monster) throw new Error(`Missing monster ${id}`);
  return {
    ...monster,
    data: JSON.parse(monster.data) as ResolvedMonster,
  };
};

describe("buildDataset", () => {
  it("stores every named entity, but skips prose folders", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    const types = new Set(dataset.entities.map((entity) => entity.type));
    expect(types).toEqual(
      new Set([
        "monster",
        "monsterFluff",
        "legendaryGroup",
        "monsterTemplate",
        "spell",
      ]),
    );
    expect(
      dataset.entities.some((entity) => entity.file.startsWith("adventure/")),
    ).toBe(false);
    expect(
      dataset.warnings.some((warning) => warning.startsWith("broken.json:")),
    ).toBe(true);
  });

  it("resolves monsters with their fluff and legendary group", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    expect(dataset.monsters.map((monster) => monster.id).sort()).toEqual([
      "giant test brute|hb",
      "orphan copy|hb",
      "test brute captain|hb",
      "test brute|hb",
    ]);

    const brute = findMonster(dataset, "test brute|hb");
    expect(brute).toMatchObject({
      name: "Test Brute",
      cr: "2",
      crValue: 2,
      type: "humanoid",
      size: "M",
      tokenUrl: "https://5e.tools/img/bestiary/tokens/HB/Test%20Brute.webp",
      imageUrl: "https://5e.tools/img/bestiary/HB/Test%20Brute.webp",
    });
    expect(JSON.parse(brute.fluff!).entries).toEqual(["Brutes are loud."]);
    expect(JSON.parse(brute.legendaryGroup!).lairActions).toEqual([
      "The brute's lair rumbles.",
    ]);
  });

  it("applies copy modifications", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    const captain = findMonster(dataset, "test brute captain|hb");
    expect(captain.data.str).toBe(16);
    expect(captain.data.cr).toBe("3");
    expect(captain.data.trait?.map((trait) => trait.name)).toEqual(["Sturdy"]);
    expect(captain.data.action?.map((action) => action.name)).toEqual([
      "Club",
      "Command",
    ]);
    expect(captain.data.action?.[0].entries[0]).toContain(
      "damage. the captain grins.",
    );
    // Text inside tags is left alone.
    expect(captain.data.action?.[0].entries[0]).toContain("{@damage 1d6 + 3}");
    // CR 3: proficiency bonus +2, Charisma -1.
    expect(captain.data.skill).toEqual({ athletics: "+5", intimidation: "+1" });
    expect(captain.data.spellcasting?.[0].will).toEqual(["{@spell mage hand}"]);
    // Copies inherit the legendary group only when preserved, and fluff not at all.
    expect(captain.legendaryGroup).not.toBe(null);
    expect(captain.fluff).toBe(null);
    expect(captain.data.page).toBeUndefined();
  });

  it("applies templates and resolves their variables", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    const giant = findMonster(dataset, "giant test brute|hb");
    expect(giant.size).toBe("L");
    expect(giant.data.trait?.at(-1)?.entries[0]).toBe(
      "The giant test brute hits with a {@hit 5} bonus (save {@dc 9}).",
    );
  });

  it("reports copies of missing monsters", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    expect(dataset.warnings).toContain(
      'Orphan Copy (HB): copy base "Missing Base" (HB) not found',
    );
    expect(findMonster(dataset, "orphan copy|hb").data._copy).toBeUndefined();
  });

  it("does not treat Foundry exports as monsters", async () => {
    const dataset = await buildDataset(path.join(fixturePath, "homebrew"));
    expect(findMonster(dataset, "test brute|hb").data.system).toBeUndefined();
    expect(
      dataset.warnings.some((warning) => warning.includes("duplicate")),
    ).toBe(false);
  });
});

describe("compendium library", () => {
  it("lists dataset folders with their import status", async () => {
    await lib.importDataset(deps(), "homebrew");
    const datasets = await lib.listDatasets(deps());
    expect(datasets.map((dataset) => dataset.name)).toEqual([
      "homebrew",
      "other",
    ]);
    expect(datasets[0].imported).toMatchObject({ monsterCount: 4 });
    expect(datasets[1].imported).toBe(null);
  });

  it("rejects folders outside the compendium directory", async () => {
    await expect(
      lib.importDataset(deps(), "../compendium_data"),
    ).rejects.toThrow("does not exist");
  });

  it("is only available to the DM", async () => {
    await expect(lib.listDatasets(deps("user"))).rejects.toThrow(
      "Insufficient permissions",
    );
    await expect(lib.importDataset(deps("user"), "homebrew")).rejects.toThrow(
      "Insufficient permissions",
    );
    expect(() => lib.getMonsterById(deps("user"), "test brute|hb")).toThrow(
      "Insufficient permissions",
    );
  });

  it("keeps monsters of the dataset that imported them first", async () => {
    await lib.importDataset(deps(), "homebrew");
    const other = await lib.importDataset(deps(), "other");
    expect(other.imported?.monsterCount).toBe(1);
    expect(other.imported?.warnings).toContain(
      'Test Brute (HB) is already imported from "homebrew"',
    );
    expect(lib.getMonsterById(deps(), "test brute|hb")?.dataset).toBe(
      "homebrew",
    );
  });

  it("replaces a dataset on re-import and deletes it on removal", async () => {
    await lib.importDataset(deps(), "homebrew");
    await lib.importDataset(deps(), "homebrew");
    expect(
      db.prepare(`SELECT COUNT(*) AS "count" FROM "compendium_monsters"`).get()
        ?.count,
    ).toBe(4);

    const removed = await lib.removeDataset(deps(), "homebrew");
    expect(removed).toMatchObject({ name: "homebrew", imported: null });
    expect(lib.getMonsterById(deps(), "test brute|hb")).toBe(null);
    expect(
      db.prepare(`SELECT COUNT(*) AS "count" FROM "compendium_entities"`).get()
        ?.count,
    ).toBe(0);
  });

  it("downloads token art once into the token image library", async () => {
    await lib.importDataset(deps(), "homebrew");
    const fetchMock = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { "content-type": "image/webp" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const first = await lib.createMonsterTokenImage(deps(), "test brute|hb");
    const second = await lib.createMonsterTokenImage(deps(), "test brute|hb");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://5e.tools/img/bestiary/tokens/HB/Test%20Brute.webp",
      expect.anything(),
    );
    expect(first).toMatchObject({ title: "Test Brute", extension: "webp" });
    expect(second.id).toBe(first.id);
    expect(
      fs.existsSync(
        path.join(
          directory,
          "files",
          "token-image",
          `${first.sha256.toString("hex")}.webp`,
        ),
      ),
    ).toBe(true);
  });
});

type MonsterConnection = {
  edges: Array<{ node: { name: string } }>;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};

describe("compendiumMonsters", () => {
  const query = async <TData>(
    source: string,
    variables?: Record<string, unknown>,
  ) => {
    const result = await graphql({
      schema,
      source,
      variableValues: variables,
      contextValue: deps(),
    });
    expect(result.errors).toBeUndefined();
    return result.data as TData;
  };

  beforeEach(async () => {
    await lib.importDataset(deps(), "homebrew");
    await lib.importDataset(deps(), "other");
  });

  it("filters by name, challenge rating, type and source", async () => {
    const names = async (filter: Record<string, unknown>) =>
      (
        await query<{ compendiumMonsters: MonsterConnection }>(
          `query ($filter: CompendiumMonsterFilter) {
            compendiumMonsters(filter: $filter) { edges { node { name } } }
          }`,
          { filter },
        )
      ).compendiumMonsters.edges.map((edge) => edge.node.name);
    expect(await names({ name: "captain" })).toEqual(["Test Brute Captain"]);
    expect(await names({ crMax: 1 })).toEqual(["Other Creature"]);
    expect(await names({ crMin: 2, crMax: 2 })).toEqual([
      "Giant Test Brute",
      "Test Brute",
    ]);
    expect(await names({ type: "beast" })).toEqual(["Other Creature"]);
    expect(await names({ source: "OTH" })).toEqual(["Other Creature"]);
  });

  it("pages through monsters ordered by name", async () => {
    const page = async (after: string | null) =>
      (
        await query<{ compendiumMonsters: MonsterConnection }>(
          `query ($after: String) {
            compendiumMonsters(first: 2, after: $after) {
              edges { node { name } }
              pageInfo { hasNextPage endCursor }
            }
          }`,
          { after },
        )
      ).compendiumMonsters;
    const first = await page(null);
    const second = await page(first.pageInfo.endCursor);
    const third = await page(second.pageInfo.endCursor);
    expect(
      [first, second, third].flatMap((result) =>
        result.edges.map((edge) => edge.node.name),
      ),
    ).toEqual([
      "Giant Test Brute",
      "Orphan Copy",
      "Other Creature",
      "Test Brute",
      "Test Brute Captain",
    ]);
    expect(third.pageInfo.hasNextPage).toBe(false);
  });

  it("returns the stat block data of a monster", async () => {
    const { compendiumMonster } = await query<{
      compendiumMonster: { uid: string; data: string; legendaryGroup: string };
    }>(
      `{ compendiumMonster(uid: "test brute|hb") { uid name data legendaryGroup } }`,
    );
    expect(compendiumMonster.uid).toBe("test brute|hb");
    expect(JSON.parse(compendiumMonster.data).hp.average).toBe(22);
    expect(JSON.parse(compendiumMonster.legendaryGroup).name).toBe(
      "Brute Lair",
    );
  });
});
