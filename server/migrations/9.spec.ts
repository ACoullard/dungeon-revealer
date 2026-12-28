import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it } from "vitest";
import { initialize } from "../database";
import * as compendiumDb from "../compendium/compendium-db";
import * as migration0 from "./0";
import * as migration1 from "./1";
import * as migration2 from "./2";
import * as migration3 from "./3";
import * as migration4 from "./4";
import * as migration5 from "./5";
import * as migration6 from "./6";
import * as migration7 from "./7";
import * as migration8 from "./8";

let directory: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-migration-9-"));
});

afterEach(() => {
  fs.removeSync(directory);
});

const createVersion9Database = (databasePath: string) => {
  const db = new DatabaseSync(databasePath);
  migration0.migrate({ db });
  migration1.migrate({ db, dataPath: directory });
  for (const migration of [
    migration2,
    migration3,
    migration4,
    migration5,
    migration6,
    migration7,
    migration8,
  ]) {
    migration.migrate({ db });
  }
  db.exec(/* SQL */ `
    INSERT INTO "compendium_datasets" (
      "name", "edition", "imported_at", "entity_count", "monster_count",
      "warning_count", "warnings"
    )
    VALUES ('2014', '2014', 0, 0, 1, 0, '[]');
    INSERT INTO "compendium_monsters" (
      "dataset", "id", "name", "source", "edition", "is_reprinted", "cr",
      "cr_value", "type", "size", "token_url", "image_url", "data", "fluff",
      "legendary_group"
    )
    VALUES (
      '2014', 'test ogre|hb', 'Test Ogre', 'HB', '2014', 0, '2', 2, 'giant',
      'L', NULL, NULL, '{"hp":{"average":59}}', '{"entries":[]}', NULL
    );
  `);
  db.close();
};

it("keeps imported monsters and their stat blocks", () => {
  const databasePath = path.join(directory, "db.sqlite");
  createVersion9Database(databasePath);

  const db = initialize({ dataPath: directory, databasePath });
  try {
    expect(db.prepare(`PRAGMA "user_version"`).get()?.user_version).toBe(10);
    const scope = compendiumDb.getEditionScope({ db }, null);
    const [monster] = compendiumDb.getPaginatedMonsters(
      { db },
      {
        first: 10,
        filter: {
          name: "ogre",
          crMin: null,
          crMax: null,
          type: null,
          source: null,
        },
        scope,
        cursor: null,
      },
    );
    expect(monster).toMatchObject({
      id: "test ogre|hb",
      name: "Test Ogre",
      cr: "2",
      size: "L",
    });
    expect(compendiumDb.getMonsterDetails({ db }, monster)).toEqual({
      data: '{"hp":{"average":59}}',
      fluff: '{"entries":[]}',
      legendaryGroup: null,
    });
  } finally {
    db.close();
  }
});
