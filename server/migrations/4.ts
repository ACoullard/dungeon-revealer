import * as sqlite from "sqlite";
import { markdownToPlainText } from "../markdown-to-plain-text";

/** Re-indexes note content, which previously omitted the first line. */
export const migrate = async (deps: { db: sqlite.Database }) => {
  const notes = await deps.db.all<Array<{ id: string; content: string }>>(
    /* SQL */ `SELECT "id", "content" FROM "notes";`,
  );
  await deps.db.exec("BEGIN;");
  try {
    for (const note of notes) {
      await deps.db.run(
        /* SQL */ `UPDATE "notes_search" SET "content" = $content WHERE "id" = $id;`,
        { $id: note.id, $content: markdownToPlainText(note.content) },
      );
    }
    await deps.db.exec(`PRAGMA "user_version" = 5;`);
    await deps.db.exec("COMMIT;");
  } catch (error) {
    await deps.db.exec("ROLLBACK;");
    throw error;
  }
};
