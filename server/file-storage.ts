import * as path from "path";
import * as fs from "fs-extra";
import { randomUUID } from "crypto";
import type { Database } from "sqlite";

type FileUploadRow = {
  id: string;
  title: string;
  path: string;
  created_at: number;
};

export type FileUploadRecord = {
  id: string;
  title: string;
  path: string;
  createdAt: number;
};

const createDatabaseInterface = (db: Database) => {
  const transformRecord = ({
    id,
    title,
    created_at: createdAt,
    path,
  }: FileUploadRow): FileUploadRecord => ({
    id,
    title,
    createdAt,
    path,
  });

  const createFileUploadRecord = ({
    id,
    title,
    path,
    createdAt,
  }: FileUploadRecord) =>
    db.run(
      `INSERT INTO "file_uploads" ("id", "title", "path", "created_at") VALUES (?, ?, ?, ?);`,
      id,
      title,
      path,
      createdAt,
    );

  const selectManyOffset = async ({ offset = 0 }: { offset?: number }) => {
    const records = await db.all<Array<FileUploadRow>>(
      `SELECT "id", "title", "path", "created_at" FROM "file_uploads" ORDER BY "created_at" DESC LIMIT 20 OFFSET ?;`,
      offset,
    );
    return records.map(transformRecord);
  };

  const selectPath = async (id: string) => {
    const record = await db.get<Pick<FileUploadRow, "path">>(
      `SELECT "path" FROM "file_uploads" WHERE "id" = ?;`,
      id,
    );
    return record ? record.path : null;
  };

  const selectRecordById = async (id: string) => {
    const record = await db.get<FileUploadRow>(
      `SELECT "id", "title", "path", "created_at" FROM "file_uploads" WHERE "id" = ?;`,
      id,
    );
    return record ? transformRecord(record) : null;
  };

  const deleteRecordById = (id: string) =>
    db.run(`DELETE FROM "file_uploads" WHERE "id" = ?;`, id);

  const updateTitleWhereId = (id: string, title: string) =>
    db.run(`UPDATE "file_uploads" SET "title" = ? WHERE "id" = ?;`, title, id);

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

  constructor({ dataDirectory, db }: { dataDirectory: string; db: Database }) {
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
    await this._db.createFileUploadRecord({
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
    const file = await this.getById(id);
    if (!file) return;
    await fs.unlink(
      path.resolve(path.join(this._storageDirectoryPath, file.path)),
    );
    await this._db.deleteRecordById(id);
  }

  async updateById(id: string, { title }: { title?: string }) {
    if (title !== undefined) {
      await this._db.updateTitleWhereId(id, title);
    }
    return this.getById(id);
  }

  async resolvePath(fileId: string): Promise<ResolvedFilePath> {
    const filePath = await this._db.selectPath(fileId);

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
