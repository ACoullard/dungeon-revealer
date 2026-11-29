import { z } from "zod";
import type { Database } from "sqlite";
import * as sql from "./sql";

export const NoteAccessTypeModel = z.enum(["admin", "public"]);

export const NoteModel = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  type: NoteAccessTypeModel,
  isEntryPoint: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type NoteModelType = z.infer<typeof NoteModel>;

const NoteRow = z
  .object({
    id: z.string(),
    title: z.string(),
    content: z.string(),
    type: NoteAccessTypeModel,
    is_entry_point: z.number(),
    created_at: z.number(),
    updated_at: z.number(),
  })
  .transform((row): NoteModelType => ({
    id: row.id,
    title: row.title,
    content: row.content,
    type: row.type,
    isEntryPoint: row.is_entry_point === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

type Dependencies = {
  db: Database;
};

const getTimestamp = () => new Date().getTime();

const selectNoteById = /* SQL */ `
  SELECT
    "id",
    "title",
    "content",
    "type",
    "is_entry_point",
    "created_at",
    "updated_at"
  FROM "notes"
  WHERE
    "id" = ?;
`;

export const getNoteById = async ({ db }: Dependencies, id: string) =>
  NoteRow.parse(await db.get(selectNoteById, id));

export const getMaybeNoteById = async ({ db }: Dependencies, id: string) =>
  NoteRow.nullable().parse((await db.get(selectNoteById, id)) ?? null);

export const getPaginatedNotes = async (
  { db }: Dependencies,
  params: {
    /* amount of items to fetch */
    first: number;
    /* whether only public notes should be returned */
    onlyPublic: boolean;
    /* whether only entrypoints should be returned */
    onlyEntryPoints: boolean;
    /* cursor which can be used to fetch more */
    cursor: null | {
      /* createdAt date of the item after which items should be fetched */
      lastCreatedAt: number;
      /* id of the item after which items should be fetched */
      lastId: string;
    };
  },
) =>
  z.array(NoteRow).parse(
    await db.all(
      /* SQL */ `
        SELECT
          "id",
          "title",
          "content",
          "type",
          "is_entry_point",
          "created_at",
          "updated_at"
        FROM "notes"
        ${sql.whereAnd(
          params.cursor
            ? `("created_at" < $last_created_at OR ("created_at" = $last_created_at AND "id" < $last_id))`
            : null,
          params.onlyEntryPoints ? `"is_entry_point" = 1` : null,
          params.onlyPublic ? `"type" = 'public'` : null,
        )}
        ORDER BY
          "created_at" DESC,
          "id" DESC
        LIMIT $first
        ;
      `,
      {
        $last_created_at: params.cursor?.lastCreatedAt,
        $last_id: params.cursor?.lastId,
        $first: params.first,
      },
    ),
  );

export const deleteNote = async ({ db }: Dependencies, noteId: string) => {
  await db.run(/* SQL */ `DELETE FROM "notes" WHERE "id" = $id;`, {
    $id: noteId,
  });
  await db.run(/* SQL */ `DELETE FROM "notes_search" WHERE "id" = $id;`, {
    $id: noteId,
  });
  return noteId;
};

export const updateOrInsertNote = async (
  { db }: Dependencies,
  record: {
    id: string;
    title: string;
    content: string;
    sanitizedContent: string;
    access: "public" | "admin";
    isEntryPoint: boolean;
  },
) => {
  await db.run(
    /* SQL */ `
      INSERT OR REPLACE INTO "notes" (
        "id",
        "title",
        "content",
        "type",
        "is_entry_point",
        "created_at",
        "updated_at"
      ) VALUES (
        $id,
        $title,
        $content,
        $type,
        $is_entry_point,
        COALESCE((SELECT "created_at" FROM "notes" WHERE id = $id), $created_at),
        $updated_at
      );
    `,
    {
      $id: record.id,
      $title: record.title,
      $content: record.content,
      $type: record.access,
      $is_entry_point: record.isEntryPoint ? 1 : 0,
      $created_at: getTimestamp(),
      $updated_at: getTimestamp(),
    },
  );

  await db.run(
    /* SQL */ `
      INSERT OR REPLACE INTO "notes_search" (
        "rowid",
        "id",
        "title",
        "content",
        "access"
      ) VALUES (
        COALESCE((SELECT "rowid" FROM "notes_search" WHERE id = $id), NULL),
        $id,
        $title,
        $sanitized_content,
        $access
      );
    `,
    {
      $id: record.id,
      $title: record.title,
      $sanitized_content: record.sanitizedContent,
      $access: record.access,
    },
  );
  return record.id;
};

const NoteSearchMatchRow = z
  .object({
    note_id: z.string(),
    title: z.string(),
    preview: z.string(),
  })
  .transform((row) => ({
    noteId: row.note_id,
    title: row.title,
    preview: row.preview,
  }));

export type NoteSearchMatchType = z.infer<typeof NoteSearchMatchRow>;

export const searchNotes = async (
  { db }: Dependencies,
  query: string,
  onlyPublic: boolean,
) =>
  z.array(NoteSearchMatchRow).parse(
    await db.all(
      /* SQL */ `
        SELECT
          "id" as "note_id",
          "title",
          snippet("notes_search", 2, char(2), char(3), "...", 16) as "preview"
        FROM "notes_search"
        WHERE
          "notes_search" MATCH $query
        ORDER BY
          bm25("notes_search", 1.0, 100.0, 0.0) ASC
        LIMIT 10
        ;
      `,
      {
        $query: `(title:"${query}" OR (title:"${query}"* OR content:"${query}"*))${
          onlyPublic ? ` AND access:"public"` : ""
        }`,
      },
    ),
  );
