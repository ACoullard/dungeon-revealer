import type { DatabaseSync } from "node:sqlite";

/**
 * Moves the stat block JSON of compendium monsters into its own table. Stored
 * inline, it spread the columns that every monster search scans over tens of
 * megabytes, which each search re-read from disk.
 */
export const migrate = (deps: { db: DatabaseSync }) => {
  deps.db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 10;
    CREATE TABLE "compendium_monster_details" (
      "dataset" TEXT NOT NULL,
      "id" TEXT NOT NULL,
      "data" TEXT NOT NULL,
      "fluff" TEXT,
      "legendary_group" TEXT,
      PRIMARY KEY ("dataset", "id")
    );
    INSERT INTO "compendium_monster_details" ("dataset", "id", "data", "fluff", "legendary_group")
      SELECT "dataset", "id", "data", "fluff", "legendary_group" FROM "compendium_monsters";
    CREATE TABLE "compendium_monster_summaries" (
      "dataset" TEXT NOT NULL,
      "id" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "source" TEXT NOT NULL,
      "edition" TEXT NOT NULL,
      "is_reprinted" INTEGER NOT NULL,
      "cr" TEXT,
      "cr_value" REAL,
      "type" TEXT,
      "size" TEXT,
      "token_url" TEXT,
      "image_url" TEXT,
      PRIMARY KEY ("dataset", "id")
    );
    INSERT INTO "compendium_monster_summaries"
      SELECT
        "dataset", "id", "name", "source", "edition", "is_reprinted", "cr",
        "cr_value", "type", "size", "token_url", "image_url"
      FROM "compendium_monsters";
    DROP TABLE "compendium_monsters";
    ALTER TABLE "compendium_monster_summaries" RENAME TO "compendium_monsters";
    CREATE INDEX "compendium_monsters_id" ON "compendium_monsters" ("id");
    CREATE INDEX "compendium_monsters_name_id" ON "compendium_monsters" ("name" COLLATE NOCASE, "id");
    COMMIT;
  `);
};
