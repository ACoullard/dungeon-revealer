import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import { createHash } from "crypto";
import * as auth from "../auth";
import * as tokenImageDb from "../token-image-db";
import * as db from "./compendium-db";
import { buildDataset } from "./compendium-import";
import { folderExists, listFolder, requireFolder } from "./compendium-folder";
import { EDITIONS, type Edition } from "./creature";

export type CompendiumDependencies = db.Dependencies & auth.SessionDependency;

export type SourceStatus = {
  edition: Edition;
  path: string | null;
  pathExists: boolean;
  imported: db.DatasetType | null;
};

const importsInProgress = new Set<Edition>();

export const listSources = async (
  deps: CompendiumDependencies,
): Promise<SourceStatus[]> => {
  auth.requireAdmin(deps);
  const paths = db.getSourcePaths(deps);
  const imported = new Map(
    db.listDatasets(deps).map((dataset) => [dataset.edition, dataset]),
  );
  return Promise.all(
    EDITIONS.map(async (edition) => {
      const sourcePath = paths.get(edition) ?? null;
      return {
        edition,
        path: sourcePath,
        pathExists: sourcePath !== null && (await folderExists(sourcePath)),
        imported: imported.get(edition) ?? null,
      };
    }),
  );
};

const getSource = async (deps: CompendiumDependencies, edition: Edition) =>
  (await listSources(deps)).find((source) => source.edition === edition)!;

export const updateSourcePath = async (
  deps: CompendiumDependencies,
  params: { edition: Edition; path: string },
): Promise<SourceStatus> => {
  auth.requireAdmin(deps);
  db.setSourcePath(deps, {
    edition: params.edition,
    path: await requireFolder(params.path),
  });
  return getSource(deps, params.edition);
};

export const importSource = async (
  deps: CompendiumDependencies,
  edition: Edition,
): Promise<SourceStatus> => {
  auth.requireAdmin(deps);
  const sourcePath = db.getSourcePaths(deps).get(edition);
  if (sourcePath === undefined) {
    throw new Error("Choose a folder first.");
  }
  if (importsInProgress.has(edition)) {
    throw new Error("The folder is already being imported.");
  }
  importsInProgress.add(edition);
  try {
    const dataset = await buildDataset(await requireFolder(sourcePath));
    db.replaceDataset(deps, { edition, dataset, importedAt: Date.now() });
  } finally {
    importsInProgress.delete(edition);
  }
  return getSource(deps, edition);
};

export const removeSourceData = async (
  deps: CompendiumDependencies,
  edition: Edition,
): Promise<SourceStatus> => {
  auth.requireAdmin(deps);
  db.removeDataset(deps, edition);
  return getSource(deps, edition);
};

/** Lists the subfolders of a folder on the server, the user's home folder by default. */
export const browseFolder = (
  deps: CompendiumDependencies,
  folderPath: string | null,
) => {
  auth.requireAdmin(deps);
  return listFolder(folderPath ?? os.homedir());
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
