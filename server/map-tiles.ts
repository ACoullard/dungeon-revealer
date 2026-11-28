import { createHash } from "crypto";
import * as path from "path";
import fs from "fs-extra";
import sharp from "sharp";

const TILE_SIZE = 512;
const TILE_OVERLAP = 1;
const MAX_INPUT_PIXELS = 20_000 * 20_000;
const IMAGE_BASENAME = "image";

// The operation cache would keep decoded map images in memory between jobs.
sharp.cache(false);

/** Describes a DeepZoom pyramid; level `maxLevel` is the full-resolution image. */
export type TileManifest = {
  width: number;
  height: number;
  tileSize: number;
  overlap: number;
  minLevel: number;
  maxLevel: number;
  format: "webp";
};

export type MapImageInfo = {
  width: number;
  height: number;
  /** Content hash of the map image. */
  version: string;
  tiles: TileManifest | null;
};

type MapImageSource = {
  mapId: string;
  folder: string;
  imagePath: string;
};

type Entry = {
  sourceKey: string;
  /** Resolves once the image is inspected and existing tiles are found. */
  ready: Promise<Omit<MapImageInfo, "tiles"> | null>;
  tiles: TileManifest | null;
  job: Promise<void> | null;
};

const hashFile = (filePath: string) =>
  new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    fs.createReadStream(filePath)
      .on("error", reject)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex").slice(0, 16)));
  });

const openImage = (imagePath: string) =>
  sharp(imagePath, { limitInputPixels: MAX_INPUT_PIXELS, autoOrient: true });

const getTilesDirectory = (mapFolder: string) => path.join(mapFolder, "tiles");

/** Resolves a tile path, or `null` for malformed requests, which could escape the tile directory. */
export const resolveTilePath = (
  mapFolder: string,
  version: string,
  level: string,
  file: string,
) => {
  if (
    !/^[0-9a-f]+$/.test(version) ||
    !/^\d+$/.test(level) ||
    !/^\d+_\d+\.webp$/.test(file)
  ) {
    return null;
  }
  return path.join(
    getTilesDirectory(mapFolder),
    version,
    `${IMAGE_BASENAME}_files`,
    level,
    file,
  );
};

/**
 * Generates and tracks the tile pyramids of map images. Generation runs in the
 * background, one map at a time, since large images need a lot of memory.
 */
export class MapTiles {
  private entries = new Map<string, Entry>();
  private queue: Promise<void> = Promise.resolve();
  private onTilesReady: (mapId: string) => void;

  constructor(params: { onTilesReady: (mapId: string) => void }) {
    this.onTilesReady = params.onTilesReady;
  }

  /** Returns `null` if the image cannot be read. */
  async getMapImage(source: MapImageSource): Promise<MapImageInfo | null> {
    const entry = await this.getEntry(source);
    const info = await entry?.ready;
    return info && entry ? { ...info, tiles: entry.tiles } : null;
  }

  /** Waits for running work on the map and removes its tiles. */
  async discard(mapId: string, folder: string) {
    const entry = this.entries.get(mapId);
    this.entries.delete(mapId);
    await entry?.ready;
    await entry?.job;
    await fs.remove(getTilesDirectory(folder));
  }

  private async getEntry(source: MapImageSource) {
    const stat = await fs.stat(source.imagePath).catch(() => null);
    if (!stat) {
      return null;
    }
    const sourceKey = `${source.imagePath}:${stat.size}:${stat.mtimeMs}`;
    const existing = this.entries.get(source.mapId);
    if (existing?.sourceKey === sourceKey) {
      return existing;
    }

    const entry: Entry = {
      sourceKey,
      ready: Promise.resolve(null),
      tiles: null,
      job: null,
    };
    entry.ready = this.inspect(source, entry);
    this.entries.set(source.mapId, entry);
    return entry;
  }

  private async inspect(source: MapImageSource, entry: Entry) {
    try {
      const [version, metadata] = await Promise.all([
        hashFile(source.imagePath),
        openImage(source.imagePath).metadata(),
      ]);
      const manifestPath = path.join(
        getTilesDirectory(source.folder),
        version,
        "manifest.json",
      );
      if (await fs.pathExists(manifestPath)) {
        entry.tiles = await fs.readJson(manifestPath);
      } else {
        entry.job = this.enqueue(async () => {
          if (this.entries.get(source.mapId) !== entry) {
            return;
          }
          entry.tiles = await this.generate(source, version);
          if (this.entries.get(source.mapId) === entry) {
            this.onTilesReady(source.mapId);
          }
        }).catch((error) => {
          console.error(
            `Failed to generate tiles for map '${source.mapId}'.`,
            error,
          );
        });
      }
      return {
        version,
        width: metadata.autoOrient.width,
        height: metadata.autoOrient.height,
      };
    } catch (error) {
      console.error(
        `Failed to read the image of map '${source.mapId}'.`,
        error,
      );
      return null;
    }
  }

  private enqueue(task: () => Promise<void>) {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async generate(
    source: MapImageSource,
    version: string,
  ): Promise<TileManifest> {
    const tilesDirectory = getTilesDirectory(source.folder);
    const target = path.join(tilesDirectory, version);
    const staging = `${target}.partial`;
    await fs.remove(staging);
    await fs.mkdirp(staging);

    const output = await openImage(source.imagePath)
      .webp({ quality: 90 })
      .tile({
        size: TILE_SIZE,
        overlap: TILE_OVERLAP,
        layout: "dz",
        depth: "onetile",
      })
      .toFile(path.join(staging, IMAGE_BASENAME));

    const levels = (
      await fs.readdir(path.join(staging, `${IMAGE_BASENAME}_files`))
    )
      .filter((name) => /^\d+$/.test(name))
      .map(Number);
    const manifest: TileManifest = {
      width: output.width,
      height: output.height,
      tileSize: TILE_SIZE,
      overlap: TILE_OVERLAP,
      minLevel: Math.min(...levels),
      maxLevel: Math.max(...levels),
      format: "webp",
    };
    await fs.writeJson(path.join(staging, "manifest.json"), manifest);
    await fs.remove(target);
    await fs.move(staging, target);

    for (const name of await fs.readdir(tilesDirectory)) {
      if (name !== version) {
        await fs.remove(path.join(tilesDirectory, name));
      }
    }
    return manifest;
  }
}
