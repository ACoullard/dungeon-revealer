import type { DatabaseSync } from "node:sqlite";

export const migrate = (deps: { db: DatabaseSync }) => {
  deps.db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 8;
    CREATE TABLE "token_bag_items" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "kind" TEXT NOT NULL CHECK ("kind" IN ('template', 'unique')),
      "title" TEXT NOT NULL,
      "label" TEXT NOT NULL,
      "color" TEXT NOT NULL,
      "size_in_cells" REAL NOT NULL,
      "token_image_id" TEXT,
      "notes" TEXT NOT NULL,
      "note_reference_id" TEXT,
      "monster_id" TEXT,
      "is_visible_for_players" INTEGER NOT NULL,
      "is_movable_by_players" INTEGER NOT NULL,
      "is_locked" INTEGER NOT NULL,
      "number_copies" INTEGER NOT NULL,
      "created_at" INTEGER NOT NULL,
      "updated_at" INTEGER NOT NULL
    );
    CREATE INDEX "index_token_bag_items_title" ON "token_bag_items" ("title");
    COMMIT;
  `);
};
