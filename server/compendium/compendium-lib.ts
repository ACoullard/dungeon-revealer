import * as fs from "fs-extra";
import * as path from "path";
import { createHash } from "crypto";
import * as auth from "../auth";
import * as tokenImageDb from "../token-image-db";
import * as db from "./compendium-db";
import { buildDataset } from "./compendium-import";
import { listDatasetFolders, resolveDatasetPath } from "./compendium-folder";
import type { Edition } from "./creature";

export type CompendiumDependencies = db.Dependencies &
  auth.SessionDependency & {
    compendiumPath: string;
  };

export type DatasetStatus = {
  name: string;
  folderExists: boolean;
  imported: db.DatasetType | null;
};

const importsInProgress = new Set<string>();

export const listDatasets = async (
  deps: CompendiumDependencies,
): Promise<DatasetStatus[]> => {
  auth.requireAdmin(deps);
  const folders = new Set(await listDatasetFolders(deps.compendiumPath));
  const imported = new Map(
    db.listDatasets(deps).map((dataset) => [dataset.name, dataset]),
  );
  return [...new Set([...folders, ...imported.keys()])]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({
      name,
      folderExists: folders.has(name),
      imported: imported.get(name) ?? null,
    }));
};

const getDatasetStatus = async (deps: CompendiumDependencies, name: string) => {
  const status = (await listDatasets(deps)).find(
    (dataset) => dataset.name === name,
  );
  if (!status) {
    throw new Error(`Compendium dataset "${name}" does not exist.`);
  }
  return status;
};

export const importDataset = async (
  deps: CompendiumDependencies,
  name: string,
): Promise<DatasetStatus> => {
  auth.requireAdmin(deps);
  const datasetPath = await resolveDatasetPath(deps.compendiumPath, name);
  if (importsInProgress.has(name)) {
    throw new Error(`Compendium dataset "${name}" is already being imported.`);
  }
  importsInProgress.add(name);
  try {
    const dataset = await buildDataset(datasetPath);
    db.replaceDataset(deps, { name, dataset, importedAt: Date.now() });
  } finally {
    importsInProgress.delete(name);
  }
  return getDatasetStatus(deps, name);
};

export const removeDataset = async (
  deps: CompendiumDependencies,
  name: string,
): Promise<DatasetStatus | null> => {
  auth.requireAdmin(deps);
  db.removeDataset(deps, name);
  return (
    (await listDatasets(deps)).find((dataset) => dataset.name === name) ?? null
  );
};

export const getPaginatedMonsters = (
  deps: CompendiumDependencies,
  params: Omit<db.GetPaginatedMonstersParameter, "scope"> & {
    edition: Edition | null;
  },
) => {
  auth.requireAdmin(deps);
  return db.getPaginatedMonsters(deps, {
    ...params,
    scope: db.getEditionScope(deps, params.edition),
  });
};

/** A monster by uid, preferring the given edition's dataset when several import it. */
export const getMonsterById = (
  deps: CompendiumDependencies,
  id: string,
  edition: Edition | null,
) => {
  auth.requireAdmin(deps);
  return db.getMonsterById(deps, id, db.getEditionScope(deps, edition));
};

export const getMonsterDetails = (
  deps: CompendiumDependencies,
  monster: { dataset: string; id: string },
) => {
  auth.requireAdmin(deps);
  return db.getMonsterDetails(deps, monster);
};

export const getActiveEdition = (
  deps: CompendiumDependencies,
  edition: Edition | null,
) => {
  auth.requireAdmin(deps);
  return db.getEditionScope(deps, edition).edition;
};

export const getMonsterFilterOptions = (
  deps: CompendiumDependencies,
  edition: Edition | null,
) => {
  auth.requireAdmin(deps);
  return db.getMonsterFilterOptions(deps, db.getEditionScope(deps, edition));
};

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

const DOWNLOAD_TIMEOUT_MS = 20_000;

/** Downloads the monster's token art into the token image library, reusing an identical image. */
export const createMonsterTokenImage = async (
  deps: CompendiumDependencies & { fileStoragePath: string },
  monsterId: string,
) => {
  auth.requireAdmin(deps);
  const monster = db.getMonsterById(
    deps,
    monsterId,
    db.getEditionScope(deps, null),
  );
  if (!monster) {
    throw new Error("Monster not found.");
  }
  if (!monster.tokenUrl) {
    throw new Error(`${monster.name} has no token image.`);
  }

  const response = await fetch(monster.tokenUrl, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Downloading the token image failed (HTTP ${response.status}).`,
    );
  }
  const contentType = (response.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim();
  const extension = IMAGE_EXTENSIONS[contentType];
  if (!extension) {
    throw new Error(`Unsupported token image type "${contentType}".`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(buffer).digest("hex");

  const existing = tokenImageDb.getTokenImageBySHA256(deps, sha256);
  if (existing) {
    return existing;
  }

  const filePath = path.join(
    deps.fileStoragePath,
    "token-image",
    `${sha256}.${extension}`,
  );
  await fs.mkdirp(path.dirname(filePath));
  await fs.writeFile(filePath, buffer);
  const id = tokenImageDb.createTokenImage(deps, {
    title: monster.name,
    sha256,
    sourceSha256: null,
    fileExtension: extension,
  });
  return tokenImageDb.getTokenById(deps, id);
};
