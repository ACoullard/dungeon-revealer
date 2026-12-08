import * as fs from "fs/promises";
import * as path from "path";

/** Prose and derived data that holds no entities. */
const SKIPPED_TOP_LEVEL_DIRECTORIES = new Set([
  "adventure",
  "book",
  "generated",
]);

/** A folder that is missing or cannot be read. */
export class FolderError extends Error {}

const toFolderError = (error: unknown, folderPath: string) => {
  switch ((error as NodeJS.ErrnoException).code) {
    case "ENOENT":
      return new FolderError(`The folder "${folderPath}" does not exist.`);
    case "ENOTDIR":
      return new FolderError(`"${folderPath}" is not a folder.`);
    case "EACCES":
    case "EPERM":
      return new FolderError(`The folder "${folderPath}" cannot be read.`);
    default:
      return error;
  }
};

/** The absolute, normalized path of an existing folder. */
export const requireFolder = async (folderPath: string) => {
  if (!path.isAbsolute(folderPath)) {
    throw new FolderError("The folder path must be absolute.");
  }
  const resolved = path.resolve(folderPath);
  let stat;
  try {
    stat = await fs.stat(resolved);
  } catch (error) {
    throw toFolderError(error, resolved);
  }
  if (!stat.isDirectory()) {
    throw new FolderError(`"${resolved}" is not a folder.`);
  }
  return resolved;
};

export const folderExists = (folderPath: string) =>
  fs.stat(folderPath).then(
    (stat) => stat.isDirectory(),
    () => false,
  );

const listRoots = async () => {
  if (process.platform !== "win32") return ["/"];
  const drives = [...Array(26)].map(
    (_, index) => `${String.fromCharCode(65 + index)}:\\`,
  );
  const exists = await Promise.all(drives.map(folderExists));
  return drives.filter((_, index) => exists[index]);
};

const readSubfolders = async (folderPath: string) => {
  let entries;
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch (error) {
    throw toFolderError(error, folderPath);
  }
  const isFolder = await Promise.all(
    entries.map((entry) =>
      entry.isSymbolicLink()
        ? folderExists(path.join(folderPath, entry.name))
        : entry.isDirectory(),
    ),
  );
  return entries
    .filter((_, index) => isFolder[index])
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((name) => ({ name, path: path.join(folderPath, name) }));
};

export type FolderListing = {
  path: string;
  parent: string | null;
  folders: Array<{ name: string; path: string }>;
  roots: string[];
  /** Why the folder cannot be listed. */
  error: string | null;
};

export const listFolder = async (
  folderPath: string,
): Promise<FolderListing> => {
  const resolved = path.isAbsolute(folderPath)
    ? path.resolve(folderPath)
    : folderPath;
  const parent = path.dirname(resolved);
  const listing = {
    path: resolved,
    parent: path.isAbsolute(resolved) && parent !== resolved ? parent : null,
    roots: await listRoots(),
  };
  try {
    return {
      ...listing,
      folders: await readSubfolders(await requireFolder(resolved)),
      error: null,
    };
  } catch (error) {
    if (!(error instanceof FolderError)) throw error;
    return { ...listing, folders: [], error: error.message };
  }
};

const listJsonFiles = async (
  root: string,
  relative = "",
): Promise<string[]> => {
  const entries = await fs.readdir(path.join(root, relative), {
    withFileTypes: true,
  });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const entryPath = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (relative === "" && SKIPPED_TOP_LEVEL_DIRECTORIES.has(entry.name)) {
        continue;
      }
      files.push(...(await listJsonFiles(root, entryPath)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
      files.push(entryPath);
    }
  }
  return files;
};

export type DataFile =
  | { file: string; data: unknown; error?: undefined }
  | { file: string; error: string };

/** Reads the dataset's JSON files one by one, as paths relative to the dataset folder. */
export async function* readDataFiles(
  datasetPath: string,
): AsyncGenerator<DataFile> {
  for (const file of await listJsonFiles(datasetPath)) {
    try {
      const content = await fs.readFile(path.join(datasetPath, file), "utf8");
      yield { file, data: JSON.parse(content) as unknown };
    } catch (error) {
      yield { file, error: (error as Error).message };
    }
  }
}
