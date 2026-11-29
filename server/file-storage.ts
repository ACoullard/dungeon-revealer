import * as path from "path";
import * as fs from "fs-extra";
import { randomUUID } from "crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";

const FileUploadRow = z
  .object({
    id: z.string(),
    title: z.string(),
    path: z.string(),
    created_at: z.number(),
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    path: row.path,
    createdAt: row.created_at,
  }));

export type FileUploadRecord = z.infer<typeof FileUploadRow>;

const createDatabaseInterface = (db: DatabaseSync) => {
  const createFileUploadRecord = ({
    id,
    title,
    path,
    createdAt,
  }: FileUploadRecord) =>
    db
      .prepare(
        `INSERT INTO "file_uploads" ("id", "title", "path", "created_at") VALUES (?, ?, ?, ?);`,
      )
      .run(id, title, path, createdAt);

  const selectManyOffset = ({ offset = 0 }: { offset?: number }) =>
    z
      .array(FileUploadRow)
      .parse(
        db
          .prepare(
            `SELECT "id", "title", "path", "created_at" FROM "file_uploads" ORDER BY "created_at" DESC LIMIT 20 OFFSET ?;`,
          )
          .all(offset),
      );

  const selectRecordById = (id: string) =>
    FileUploadRow.nullable().parse(
      db
        .prepare(
          `SELECT "id", "title", "path", "created_at" FROM "file_uploads" WHERE "id" = ?;`,
        )
        .get(id) ?? null,
    );

  const selectPath = (id: string) => selectRecordById(id)?.path ?? null;

  const deleteRecordById = (id: string) =>
    db.prepare(`DELETE FROM "file_uploads" WHERE "id" = ?;`).run(id);

  const updateTitleWhereId = (id: string, title: string) =>
    db
      .prepare(`UPDATE "file_uploads" SET "title" = ? WHERE "id" = ?;`)
      .run(title, id);

  return {
    createFileUploadRecord,
    selectManyOffset,
    selectPath,
    selectRecordById,
    deleteRecordById,
    updateTitleWhereId,
  };
};

export type ResolvedFilePath =
  | { error: { code: "ERR_NOT_FOUND" }; data: null }
  | { error: null; data: { filePath: string } };

export class FileStorage {
  private _storageDirectoryPath: string;
  private _db: ReturnType<typeof createDatabaseInterface>;

  constructor({
    dataDirectory,
    db,
  }: {
    dataDirectory: string;
    db: DatabaseSync;
  }) {
    this._storageDirectoryPath = path.join(dataDirectory, "files");
    this._db = createDatabaseInterface(db);
    fs.mkdirpSync(this._storageDirectoryPath);
  }

  async store({
    fileName: originalFileName,
    filePath,
    fileExtension,
  }: {
    fileName: string;
    filePath: string;
    fileExtension: string | null;
  }) {
    const id = randomUUID();
    const fileName = `${id}.${fileExtension}`;
    const destinationPath = path.join(this._storageDirectoryPath, fileName);
    const relativeDestinationPath = path.relative(
      this._storageDirectoryPath,
      destinationPath,
    );

    await fs.move(filePath, destinationPath);
    this._db.createFileUploadRecord({
      id,
      title: originalFileName,
      path: relativeDestinationPath,
      createdAt: new Date().getTime(),
    });

    return this.getById(id);
  }

  list(offset: number) {
    return this._db.selectManyOffset({ offset });
  }

  getById(id: string) {
    return this._db.selectRecordById(id);
  }

  async deleteById(id: string) {
    const file = this.getById(id);
    if (!file) return;
    await fs.unlink(
      path.resolve(path.join(this._storageDirectoryPath, file.path)),
    );
    this._db.deleteRecordById(id);
  }

  updateById(id: string, { title }: { title?: string }) {
    if (title !== undefined) {
      this._db.updateTitleWhereId(id, title);
    }
    return this.getById(id);
  }

  resolvePath(fileId: string): ResolvedFilePath {
    const filePath = this._db.selectPath(fileId);

    if (!filePath) {
      return {
        error: {
          code: "ERR_NOT_FOUND",
        },
        data: null,
      };
    }
    return {
      error: null,
      data: { filePath: path.resolve(this._storageDirectoryPath, filePath) },
    };
  }
}
