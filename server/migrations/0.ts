import type { DatabaseSync } from "node:sqlite";

export const migrate = ({ db }: { db: DatabaseSync }) => {
  db.exec(/* SQL */ `
    BEGIN;
    PRAGMA "user_version" = 1;
    CREATE TABLE "file_uploads" (
      "id" TEXT PRIMARY KEY NOT NULL,
      "title" TEXT NOT NULL,
      "path" TEXT NOT NULL,
      "created_at" INT NOT NULL
    );
    COMMIT;
  `);
};
