import type { DatabaseSync } from "node:sqlite";

/**
 * Adds rules editions to the compendium and lets datasets of different
 * editions hold the same monster. Imported data is derived from the compendium
 * folders, so it is dropped and has to be imported again.
 */
export const migrate = (deps: { db: DatabaseSync }) => {
  deps.db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 7;
    DELETE FROM "compendium_entities";
    DELETE FROM "compendium_datasets";
    ALTER TABLE "compendium_datasets" ADD COLUMN "edition" TEXT NOT NULL DEFAULT '2014';
    DROP TABLE "compendium_monsters";
    CREATE TABLE "compendium_monsters" (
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
      "data" TEXT NOT NULL,
      "fluff" TEXT,
      "legendary_group" TEXT,
      PRIMARY KEY ("dataset", "id")
    );
    CREATE INDEX "compendium_monsters_id" ON "compendium_monsters" ("id");
    CREATE INDEX "compendium_monsters_name_id" ON "compendium_monsters" ("name" COLLATE NOCASE, "id");
    COMMIT;
  `);
};
