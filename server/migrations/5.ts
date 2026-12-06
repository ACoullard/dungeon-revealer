import type { DatabaseSync } from "node:sqlite";

export const migrate = (deps: { db: DatabaseSync }) => {
  deps.db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 6;
    CREATE TABLE "compendium_datasets" (
      "name" TEXT NOT NULL PRIMARY KEY,
      "imported_at" INTEGER NOT NULL,
      "entity_count" INTEGER NOT NULL,
      "monster_count" INTEGER NOT NULL,
      "warning_count" INTEGER NOT NULL,
      "warnings" TEXT NOT NULL
    );
    CREATE TABLE "compendium_entities" (
      "id" INTEGER NOT NULL PRIMARY KEY,
      "dataset" TEXT NOT NULL,
      "type" TEXT NOT NULL,
      "source" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "file" TEXT NOT NULL,
      "data" TEXT NOT NULL
    );
    CREATE INDEX "compendium_entities_dataset" ON "compendium_entities" ("dataset");
    CREATE INDEX "compendium_entities_type_source_name" ON "compendium_entities" ("type", "source", "name");
    CREATE TABLE "compendium_monsters" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "dataset" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "source" TEXT NOT NULL,
      "cr" TEXT,
      "cr_value" REAL,
      "type" TEXT,
      "size" TEXT,
      "token_url" TEXT,
      "image_url" TEXT,
      "data" TEXT NOT NULL,
      "fluff" TEXT,
      "legendary_group" TEXT
    );
    CREATE INDEX "compendium_monsters_dataset" ON "compendium_monsters" ("dataset");
    CREATE INDEX "compendium_monsters_name_id" ON "compendium_monsters" ("name" COLLATE NOCASE, "id");
    COMMIT;
  `);
};
