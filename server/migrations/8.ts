import type { DatabaseSync } from "node:sqlite";

/**
 * Compendium data comes from one folder per rules edition, chosen by the DM,
 * instead of every folder in the compendium directory. A dataset is named
 * after its edition, so earlier imports are dropped.
 */
export const migrate = (deps: { db: DatabaseSync }) => {
  deps.db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 9;
    DELETE FROM "compendium_entities";
    DELETE FROM "compendium_monsters";
    DELETE FROM "compendium_datasets";
    CREATE TABLE "compendium_sources" (
      "edition" TEXT NOT NULL PRIMARY KEY CHECK ("edition" IN ('2014', '2024')),
      "path" TEXT NOT NULL
    );
    COMMIT;
  `);
};
