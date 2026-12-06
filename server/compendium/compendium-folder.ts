import * as fs from "fs/promises";
import * as path from "path";

export const COMPENDIUM_DIRECTORY_NAME = "compendium_data";

/** Prose and derived data that holds no entities. */
const SKIPPED_TOP_LEVEL_DIRECTORIES = new Set([
  "adventure",
  "book",
  "generated",
]);

export const listDatasetFolders = async (compendiumPath: string) => {
  try {
    const entries = await fs.readdir(compendiumPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
};

/** Only names that exist in the compendium folder are accepted, so no path can escape it. */
export const resolveDatasetPath = async (
  compendiumPath: string,
  name: string,
) => {
  const names = await listDatasetFolders(compendiumPath);
  if (!names.includes(name)) {
    throw new Error(`Compendium folder "${name}" does not exist.`);
  }
  return path.join(compendiumPath, name);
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
