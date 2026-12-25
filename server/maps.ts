import path from "path";
import fs from "fs-extra";
import junk from "junk";
import { randomUUID } from "crypto";
import { z } from "zod";
import type { MapTiles } from "./map-tiles";

const isDirectory = (source: string) => fs.lstatSync(source).isDirectory();

const prepareToken = (token: { [key: string]: unknown }): MapTokenEntity => {
  if (typeof token.type !== "string") {
    token.type = "entity";
  }
  if (typeof token.title !== "string") {
    token.title = "";
  }
  if (typeof token.description !== "string") {
    token.description = "";
  }
  if (token.isLocked === undefined) {
    token.isLocked = false;
  }
  if (token.isMovableByPlayers === undefined) {
    token.isMovableByPlayers = true;
  }
  if (token.rotation === undefined) {
    token.rotation = 0;
  }
  if (token.reference === undefined) {
    token.reference = null;
  }
  if ("tokenImageId" in token === false) {
    token.tokenImageId = null;
  }
  if (typeof token.notes !== "string") {
    token.notes = "";
  }
  if (typeof token.monsterId !== "string") {
    token.monsterId = null;
  }
  if (typeof token.bagItemId !== "string") {
    token.bagItemId = null;
  }

  return token as MapTokenEntity;
};

const preparePlacement = (placement: {
  [key: string]: unknown;
}): MapTokenPlacementEntity => ({
  id: String(placement.id),
  bagItemId: String(placement.bagItemId),
  x: Number(placement.x ?? 0),
  y: Number(placement.y ?? 0),
  radius: Number(placement.radius ?? 25),
  rotation: Number(placement.rotation ?? 0),
  isVisibleForPlayers: placement.isVisibleForPlayers === true,
  isMovableByPlayers: placement.isMovableByPlayers === true,
  isLocked: placement.isLocked === true,
});

export type MapGridEntity = {
  color: string;
  offsetX: number;
  offsetY: number;
  columnWidth: number;
  columnHeight: number;
};

export type MapTokenEntity = {
  id: string;
  type: string;
  title: string;
  description: string;
  radius: number;
  rotation: number;
  color: string;
  label: string;
  x: number;
  y: number;
  isVisibleForPlayers: boolean;
  isMovableByPlayers: boolean;
  isLocked: boolean;
  reference: null | {
    type: string;
    id: string;
  };
  tokenImageId: string | null;
  /** Free text only the DM can see. */
  notes: string;
  /** Uid of the linked compendium monster; only the DM can see it. */
  monsterId: string | null;
  /** The Token Bag item of a unique token, or the template a copy was made from. */
  bagItemId: string | null;
};

export type MapTokenReference = MapTokenEntity["reference"];

/** The properties of a placement, which a unique token has on each map it is on. */
export const placementKeys = [
  "x",
  "y",
  "radius",
  "rotation",
  "isVisibleForPlayers",
  "isMovableByPlayers",
  "isLocked",
] as const;

/** A unique Token Bag token on a map; its other properties are stored in the Token Bag item. */
export type MapTokenPlacementEntity = Pick<
  MapTokenEntity,
  "id" | (typeof placementKeys)[number]
> & { bagItemId: string };

/** The properties a unique token shares across all maps. */
export type MapTokenSharedProps = Pick<
  MapTokenEntity,
  "label" | "color" | "tokenImageId" | "notes" | "reference" | "monsterId"
>;

/** Token properties to change; `undefined` leaves a property untouched. */
export type MapTokenChanges = {
  [Key in keyof Omit<MapTokenEntity, "id">]?: MapTokenEntity[Key] | undefined;
};

const applyTokenChanges = (
  token: MapTokenEntity,
  { reference, ...changes }: MapTokenChanges,
) => {
  for (const [key, value] of Object.entries(changes)) {
    if (value !== undefined) {
      Object.assign(token, { [key]: value });
    }
  }
  if (reference !== undefined) {
    token.reference = reference && { type: reference.type, id: reference.id };
  }
};

const applyPlacementChanges = (
  placement: MapTokenPlacementEntity,
  changes: MapTokenChanges,
) => {
  for (const key of placementKeys) {
    const value = changes[key];
    if (value !== undefined) {
      Object.assign(placement, { [key]: value });
    }
  }
};

const toMapToken = (
  placement: MapTokenPlacementEntity,
  shared: MapTokenSharedProps,
): MapTokenEntity => ({
  ...placement,
  ...shared,
  type: "entity",
  title: "",
  description: "",
});

const prepareGrid = (
  grid: null | undefined | { [key: string]: unknown },
  gridColor: string | null | undefined,
): MapGridEntity | null => {
  if (!grid) {
    return null;
  }

  const _gridColor = grid?.color ?? gridColor;
  const _offsetX = grid?.offsetX ?? grid?.x;
  const _offsetY = grid?.offsetY ?? grid?.y;
  const _columnWidth = grid?.columnWidth ?? grid?.sideLength;
  const _columnHeight = grid?.columnHeight ?? grid?.sideLength;

  return {
    color: typeof _gridColor === "string" ? _gridColor : "red",
    offsetX: typeof _offsetX === "number" ? _offsetX : 0,
    offsetY: typeof _offsetY === "number" ? _offsetY : 0,
    columnWidth: typeof _columnWidth === "number" ? _columnWidth : 10,
    columnHeight: typeof _columnHeight === "number" ? _columnHeight : 10,
  };
};

/** An area of the map in image pixels; `x` and `y` are its top-left corner. */
export type MapAreaEntity = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const MapAreaModel = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

const prepareDisplayView = (raw: unknown): MapAreaEntity | null => {
  const result = MapAreaModel.safeParse(raw);
  return result.success ? result.data : null;
};

type LegacyMapEntity = {
  id: string;
  title: string;
  fogProgressPath: string;
  fogLivePath: string;
  mapPath: string;
  showGrid?: boolean;
  showGridToPlayers?: boolean;
  gridColor?: string;
  grid?: {
    x: number;
    y: number;
    sideLength: number;
  };
};

export type MapEntity = {
  id: string;
  title: string;
  fogProgressPath: string | null;
  fogLivePath: string | null;
  mapPath: string;
  showGrid: boolean;
  showGridToPlayers: boolean;
  grid: null | MapGridEntity;
  /** The area the DM last showed on table displays. */
  displayView: MapAreaEntity | null;
  tokens: Array<MapTokenEntity>;
  /** Unique Token Bag tokens on the map; `MapView` resolves them into tokens. */
  placements: Array<MapTokenPlacementEntity>;
  fogLiveRevision: string;
  fogProgressRevision: string;
};

/** A map as it is read: its tokens include the unique tokens placed on it. */
export type MapView = Omit<MapEntity, "placements">;

/** Resolves the placements of a map into tokens, with the shared properties of their Token Bag items. */
export const toMapView = (
  { placements, ...map }: MapEntity,
  getSharedProps: (bagItemId: string) => MapTokenSharedProps | null,
): MapView => ({
  ...map,
  tokens: [
    ...map.tokens,
    ...placements.flatMap((placement) => {
      const shared = getSharedProps(placement.bagItemId);
      return shared ? [toMapToken(placement, shared)] : [];
    }),
  ],
});

/** The map as players may see it: without hidden tokens and DM-only token fields. */
export const toPlayerMap = (map: MapView) => ({
  ...map,
  tokens: map.tokens
    .filter((token) => token.isVisibleForPlayers)
    .map(
      ({
        notes: _notes,
        monsterId: _monsterId,
        bagItemId: _bagItemId,
        ...token
      }) => token,
    ),
});

export class Maps {
  private _maps: Array<MapEntity>;
  private _mapsDirectoryPath: string;
  private _processTask: <TReturnType = unknown>(
    operationIdentifier: string,
    process: () => unknown,
  ) => Promise<TReturnType>;
  private _tiles: MapTiles;

  constructor({
    processTask,
    dataDirectory,
    tiles,
  }: {
    processTask: <TReturnType = unknown>(
      operationIdentifier: string,
      process: () => unknown,
    ) => Promise<TReturnType>;
    dataDirectory: string;
    tiles: MapTiles;
  }) {
    this._mapsDirectoryPath = path.join(dataDirectory, "maps");
    fs.mkdirpSync(this._mapsDirectoryPath);
    this._processTask = processTask;
    this._tiles = tiles;
    this._maps = this._loadMaps();
  }

  _buildMapFolderPath(mapId: string) {
    return path.join(this._mapsDirectoryPath, mapId);
  }

  _loadMaps() {
    const mapDirectories = fs
      .readdirSync(this._mapsDirectoryPath)
      .filter(junk.not)
      .map((id) => this._buildMapFolderPath(id))
      .filter(isDirectory);

    return mapDirectories.map((directory) => {
      const rawConfig = fs.readFileSync(
        path.join(directory, "settings.json"),
        "utf-8",
      );
      const rawMap = JSON.parse(rawConfig) as LegacyMapEntity | MapEntity;
      const map: MapEntity = {
        id: rawMap.id,
        title: rawMap.title,
        mapPath: rawMap.mapPath,
        fogProgressPath: rawMap.fogProgressPath ?? null,
        fogLivePath: rawMap.fogLivePath ?? null,
        showGrid: rawMap.showGrid ?? false,
        showGridToPlayers: rawMap.showGridToPlayers ?? false,
        grid: prepareGrid(
          rawMap.grid,
          "gridColor" in rawMap ? rawMap.gridColor : null,
        ),
        displayView: prepareDisplayView(
          "displayView" in rawMap ? rawMap.displayView : null,
        ),
        tokens: "tokens" in rawMap ? rawMap.tokens.map(prepareToken) : [],
        placements:
          "placements" in rawMap ? rawMap.placements.map(preparePlacement) : [],
        fogProgressRevision:
          "fogProgressRevision" in rawMap
            ? rawMap.fogProgressRevision
            : randomUUID(),
        fogLiveRevision:
          "fogLiveRevision" in rawMap ? rawMap.fogLiveRevision : randomUUID(),
      };

      return map;
    });
  }

  getBasePath(map: { id: string }) {
    return path.join(this._mapsDirectoryPath, map.id);
  }

  getAll() {
    return this._maps;
  }

  /** Returns the image dimensions and tiles, generating missing tiles in the background. */
  getMapImage(map: MapEntity) {
    return this._tiles.getMapImage({
      mapId: map.id,
      folder: this._buildMapFolderPath(map.id),
      imagePath: path.join(this._buildMapFolderPath(map.id), map.mapPath),
    });
  }

  get(id: string) {
    return this._maps.find((map) => map.id === id) ?? null;
  }

  async createMap({
    title,
    filePath,
    fileExtension,
  }: {
    title: string;
    filePath: string;
    fileExtension: string | null;
  }) {
    const id = randomUUID();
    return this._processTask<MapEntity>(`map:${id}`, async () => {
      await fs.mkdirp(this._buildMapFolderPath(id));
      const mapPath = `map${fileExtension ? `.${fileExtension}` : ``}`;
      const map: MapEntity = {
        id,
        title,
        // automatically saved after interaction
        fogProgressPath: null,
        // progress becomes live when DM publishes map
        fogLivePath: null,
        mapPath,
        grid: null,
        showGrid: false,
        showGridToPlayers: false,
        displayView: null,
        tokens: [],
        placements: [],
        fogProgressRevision: randomUUID(),
        fogLiveRevision: randomUUID(),
      };

      await fs.move(filePath, path.join(this._buildMapFolderPath(id), mapPath));
      await fs.writeFile(
        path.join(this._mapsDirectoryPath, id, "settings.json"),
        JSON.stringify(map, undefined, 2),
      );

      this._maps.push(map);
      void this.getMapImage(map);

      return map;
    });
  }

  async _updateMapSettings(map: MapEntity, data: Partial<MapEntity>) {
    Object.assign(map, data);

    await fs.writeFile(
      path.join(this._buildMapFolderPath(map.id), "settings.json"),
      JSON.stringify(map, undefined, 2),
    );

    return map;
  }

  async updateMapSettings(id: string, data: Partial<MapEntity>) {
    return await this._processTask<MapEntity>(`map:${id}`, async () => {
      const map = this._maps.find((map) => map.id === id);
      if (!map) {
        throw new Error(`Map with id "${id}" not found.`);
      }
      return await this._updateMapSettings(map, data);
    });
  }

  async updateFogProgressImage(id: string, filePath: string) {
    return await this._processTask<MapEntity>(`map:${id}`, async () => {
      const map = this._maps.find((map) => map.id === id);
      if (!map) {
        throw new Error(`Map with id "${id}" not found.`);
      }

      const mapFolderPath = this._buildMapFolderPath(map.id);

      if (map.fogProgressPath) {
        await fs.remove(path.join(mapFolderPath, map.fogProgressPath));
      }

      const newMapData = {
        fogProgressPath: "fog.progress.png",
        fogProgressRevision: randomUUID(),
      };

      const fileDestination = path.join(
        mapFolderPath,
        newMapData.fogProgressPath,
      );
      await fs.move(filePath, fileDestination);
      return await this._updateMapSettings(map, newMapData);
    });
  }

  async updateFogLiveImage(id: string, filePath: string) {
    return await this._processTask<MapEntity>(`map:${id}`, async () => {
      const map = this._maps.find((map) => map.id === id);
      if (!map) {
        throw new Error(`Map with id "${id}" not found.`);
      }

      const newMapData = {
        fogLivePath: "fog.live.png",
        fogProgressPath: "fog.progress.png",
        fogLiveRevision: randomUUID(),
      };

      if (map.fogProgressPath) {
        await fs.remove(
          path.join(this._buildMapFolderPath(map.id), map.fogProgressPath),
        );
      }
      if (map.fogLivePath) {
        await fs.remove(
          path.join(this._buildMapFolderPath(map.id), map.fogLivePath),
        );
      }

      const livePath = path.join(
        this._mapsDirectoryPath,
        id,
        newMapData.fogLivePath,
      );
      // prettier-ignore
      const progressPath = path.join(this._buildMapFolderPath(map.id), newMapData.fogProgressPath);

      await fs.copyFile(filePath, livePath);
      await fs.move(filePath, progressPath);

      const updatedMap = await this._updateMapSettings(map, newMapData);

      return updatedMap;
    });
  }

  async addTokens(
    mapId: string,
    tokens: Array<{
      x?: number | null;
      y?: number | null;
      radius?: null | number;
      color?: string | null;
      label?: string | null;
      isLocked?: boolean | null;
      isVisibleForPlayers?: boolean | null;
      isMovableByPlayers?: boolean | null;
      type?: "entity" | null;
      tokenImageId?: null | string;
      rotation?: number | null;
      notes?: string | null;
      monsterId?: string | null;
      reference?: MapTokenReference;
      bagItemId?: string | null;
    }>,
  ) {
    return await this._processTask<{ tokens: Array<MapTokenEntity> }>(
      `map:${mapId}`,
      async () => {
        const map = this.get(mapId);
        if (!map) {
          throw new Error(`Map with id "${mapId}" not found.`);
        }
        const newTokens: Array<MapTokenEntity> = [];

        for (const props of tokens) {
          const token: MapTokenEntity = {
            id: randomUUID(),
            title: "",
            description: "",
            x: props.x ?? 0,
            y: props.y ?? 0,
            radius: props.radius ?? (map.grid?.columnWidth ?? 50) / 2,
            color: props.color ?? "red",
            label: props.label ?? "A",
            isVisibleForPlayers: props.isVisibleForPlayers ?? false,
            isMovableByPlayers: props.isMovableByPlayers ?? false,
            isLocked: props.isLocked ?? false,
            type: props.type ?? "entity",
            tokenImageId: props.tokenImageId ?? null,
            rotation: props.rotation ?? 0,
            notes: props.notes ?? "",
            monsterId: props.monsterId ?? null,
            reference: props.reference ?? null,
            bagItemId: props.bagItemId ?? null,
          };

          newTokens.push(token);
        }

        await this._updateMapSettings(map, {
          tokens: [...map.tokens, ...newTokens],
        });

        return {
          map,
          tokens: newTokens,
        };
      },
    );
  }

  /** Changes a token or placement; placements only take their own properties. */
  async updateToken(mapId: string, tokenId: string, changes: MapTokenChanges) {
    return await this._processTask<{ map: MapEntity }>(
      `map:${mapId}`,
      async () => {
        const map = this._requireMap(mapId);
        const token = map.tokens.find((token) => token.id === tokenId);
        const placement = map.placements.find(
          (placement) => placement.id === tokenId,
        );
        if (token) {
          applyTokenChanges(token, changes);
        } else if (placement) {
          applyPlacementChanges(placement, changes);
        } else {
          throw new Error(
            `Token with id "${tokenId}" does not exist on map with id "${mapId}".`,
          );
        }
        return { map: await this._updateMapSettings(map, {}) };
      },
    );
  }

  /** Applies the changes to the given tokens and placements of a map, ignoring ids that are not on it. */
  async updateTokens(
    mapId: string,
    tokenIds: ReadonlySet<string>,
    changes: MapTokenChanges,
  ) {
    return await this._processTask(`map:${mapId}`, async () => {
      const map = this._requireMap(mapId);
      const tokens = map.tokens.filter((token) => tokenIds.has(token.id));
      const placements = map.placements.filter((placement) =>
        tokenIds.has(placement.id),
      );
      if (tokens.length === 0 && placements.length === 0) {
        return;
      }
      tokens.forEach((token) => applyTokenChanges(token, changes));
      placements.forEach((placement) =>
        applyPlacementChanges(placement, changes),
      );
      await this._updateMapSettings(map, {});
    });
  }

  async moveTokens(
    mapId: string,
    positions: ReadonlyArray<{ id: string; x: number; y: number }>,
  ) {
    return await this._processTask(`map:${mapId}`, async () => {
      const map = this._requireMap(mapId);
      const positionsById = new Map(
        positions.map((position) => [position.id, position]),
      );
      const move = <T extends { id: string; x: number; y: number }>(
        token: T,
      ): T => {
        const position = positionsById.get(token.id);
        return position ? { ...token, x: position.x, y: position.y } : token;
      };
      await this._updateMapSettings(map, {
        tokens: map.tokens.map(move),
        placements: map.placements.map(move),
      });
    });
  }

  async removeTokensById(mapId: string, tokenIds: Set<string>) {
    return await this._processTask<Set<string>>(`map:${mapId}`, async () => {
      const map = this._requireMap(mapId);
      await this._updateMapSettings(map, {
        tokens: map.tokens.filter((token) => !tokenIds.has(token.id)),
        placements: map.placements.filter(
          (placement) => !tokenIds.has(placement.id),
        ),
      });
      return tokenIds;
    });
  }

  async addPlacement(
    mapId: string,
    props: Omit<MapTokenPlacementEntity, "id">,
  ) {
    return await this._processTask<MapTokenPlacementEntity>(
      `map:${mapId}`,
      async () => {
        const map = this._requireMap(mapId);
        const placement = { id: randomUUID(), ...props };
        await this._updateMapSettings(map, {
          placements: [...map.placements, placement],
        });
        return placement;
      },
    );
  }

  /** Turns a token into a placement of a unique Token Bag item; the placement keeps the token's id. */
  async replaceTokenWithPlacement(
    mapId: string,
    tokenId: string,
    bagItemId: string,
  ) {
    return await this._processTask(`map:${mapId}`, async () => {
      const map = this._requireMap(mapId);
      const token = map.tokens.find((token) => token.id === tokenId);
      if (!token) {
        throw new Error(
          `Token with id "${tokenId}" does not exist on map with id "${mapId}".`,
        );
      }
      const placement: MapTokenPlacementEntity = {
        id: token.id,
        bagItemId,
        x: token.x,
        y: token.y,
        radius: token.radius,
        rotation: token.rotation,
        isVisibleForPlayers: token.isVisibleForPlayers,
        isMovableByPlayers: token.isMovableByPlayers,
        isLocked: token.isLocked,
      };
      await this._updateMapSettings(map, {
        tokens: map.tokens.filter((other) => other !== token),
        placements: [...map.placements, placement],
      });
    });
  }

  /**
   * Turns placements of a unique Token Bag item into ordinary tokens with the given
   * shared properties, keeping their ids. Without a placement id, it does so on every
   * map. Returns the ids of the changed maps.
   */
  async replacePlacementsWithTokens(
    bagItemId: string,
    shared: MapTokenSharedProps,
    only?: { mapId: string; placementId: string },
  ) {
    const mapIds = only
      ? [only.mapId]
      : this.findBagItemReferences(bagItemId)
          .filter(({ isPlacement }) => isPlacement)
          .map(({ map }) => map.id);
    await Promise.all(
      [...new Set(mapIds)].map((mapId) =>
        this._processTask(`map:${mapId}`, async () => {
          const map = this._requireMap(mapId);
          const isReplaced = (placement: MapTokenPlacementEntity) =>
            placement.bagItemId === bagItemId &&
            (!only || placement.id === only.placementId);
          await this._updateMapSettings(map, {
            tokens: [
              ...map.tokens,
              ...map.placements.filter(isReplaced).map((placement) => ({
                ...toMapToken(placement, shared),
                bagItemId: null,
              })),
            ],
            placements: map.placements.filter(
              (placement) => !isReplaced(placement),
            ),
          });
        }),
      ),
    );
    return [...new Set(mapIds)];
  }

  /** Clears the template of every copy made from it and returns the ids of the changed maps. */
  async clearTemplateOfCopies(bagItemId: string) {
    const mapIds = [
      ...new Set(
        this.findBagItemReferences(bagItemId)
          .filter(({ isPlacement }) => !isPlacement)
          .map(({ map }) => map.id),
      ),
    ];
    await Promise.all(
      mapIds.map((mapId) =>
        this._processTask(`map:${mapId}`, async () => {
          const map = this._requireMap(mapId);
          await this._updateMapSettings(map, {
            tokens: map.tokens.map((token) =>
              token.bagItemId === bagItemId
                ? { ...token, bagItemId: null }
                : token,
            ),
          });
        }),
      ),
    );
    return mapIds;
  }

  /** The placements of a unique Token Bag item and the copies of a template, on every map. */
  findBagItemReferences(bagItemId: string) {
    return this._maps.flatMap((map) => [
      ...map.tokens
        .filter((token) => token.bagItemId === bagItemId)
        .map((token) => ({ map, tokenId: token.id, isPlacement: false })),
      ...map.placements
        .filter((placement) => placement.bagItemId === bagItemId)
        .map((placement) => ({
          map,
          tokenId: placement.id,
          isPlacement: true,
        })),
    ]);
  }

  private _requireMap(mapId: string) {
    const map = this.get(mapId);
    if (!map) {
      throw new Error(`Map with id "${mapId}" not found.`);
    }
    return map;
  }

  async deleteMap(id: string) {
    return await this._processTask(`map:${id}`, async () => {
      const mapIndex = this._maps.findIndex((map) => map.id === id);
      if (mapIndex === -1) {
        throw new Error(`Map with id "${id}" not found.`);
      }
      this._maps.splice(mapIndex, 1);
      await this._tiles.discard(id, this._buildMapFolderPath(id));
      await fs.remove(this._buildMapFolderPath(id));
    });
  }
}
