import type { DatabaseSync } from "node:sqlite";
import { markdownToPlainText } from "../markdown-to-plain-text";

/** Re-indexes note content, which previously omitted the first line. */
export const migrate = (deps: { db: DatabaseSync }) => {
  const notes = deps.db
    .prepare(/* SQL */ `SELECT "id", "content" FROM "notes";`)
    .all() as Array<{ id: string; content: string }>;
  const updateContent = deps.db.prepare(
    /* SQL */ `UPDATE "notes_search" SET "content" = $content WHERE "id" = $id;`,
  );
  deps.db.exec("BEGIN;");
  try {
    for (const note of notes) {
      updateContent.run({
        $id: note.id,
        $content: markdownToPlainText(note.content),
      });
    }
    deps.db.exec(`PRAGMA "user_version" = 5;`);
    deps.db.exec("COMMIT;");
  } catch (error) {
    deps.db.exec("ROLLBACK;");
    throw error;
  }
};
