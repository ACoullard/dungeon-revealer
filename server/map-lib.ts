import { randomUUID } from "crypto";
import * as path from "path";
import * as fs from "fs-extra";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import type { MapAreaEntity, MapEntity, MapGridEntity, Maps } from "./maps";
import * as auth from "./auth";
import type { Settings } from "./settings";
import {
  updateMapTokens,
  type TokenBagSyncDependencies,
} from "./token-bag-lib";

type MapsDependency = auth.SessionDependency & { maps: Maps };

type MapWriteDependencies = MapsDependency & {
  liveQueryStore: Pick<InMemoryLiveQueryStore, "invalidate">;
};

export const updateManyMapToken = async (
  deps: MapWriteDependencies & TokenBagSyncDependencies,
  params: {
    mapId: string;
    tokenIds: Set<string>;
    props: {
      color: string | undefined;
      isVisibleForPlayers: boolean | undefined;
      isMovableByPlayers: boolean | undefined;
      tokenImageId: string | null | undefined;
      rotation: number | undefined;
      label: string | undefined;
      radius: number | undefined;
      monsterId: string | null | undefined;
    };
  },
) => {
  auth.requireAdmin(deps);
  await updateMapTokens(deps, {
    mapId: params.mapId,
    tokenIds: params.tokenIds,
    changes: params.props,
  });
  return null;
};

export const moveManyMapToken = async (
  deps: MapWriteDependencies,
  params: {
    mapId: string;
    tokens: ReadonlyArray<{ id: string; x: number; y: number }>;
  },
) => {
  auth.requireAdmin(deps);
  await deps.maps.moveTokens(params.mapId, params.tokens);
  await deps.liveQueryStore.invalidate([`Map:${params.mapId}`]);
  return null;
};

export const removeManyMapToken = async (
  deps: MapWriteDependencies,
  params: { mapId: string; tokenIds: Set<string> },
) => {
  auth.requireAdmin(deps);
  await deps.maps.removeTokensById(params.mapId, params.tokenIds);
  await deps.liveQueryStore.invalidate([`Map:${params.mapId}`]);
  return null;
};

export const addManyMapToken = async (
  deps: MapWriteDependencies,
  params: {
    mapId: string;
    tokenProps: Array<{
      x?: number | null;
      y?: number | null;
      radius?: null | number;
      rotation?: null | number;
      color?: string | null;
      label?: string | null;
      isLocked?: boolean | null;
      isVisibleForPlayers?: boolean | null;
      isMovableByPlayers?: boolean | null;
      tokenImageId?: null | string;
      notes?: null | string;
      monsterId?: null | string;
    }>;
  },
) => {
  auth.requireAdmin(deps);
  await deps.maps.addTokens(params.mapId, params.tokenProps);
  await deps.liveQueryStore.invalidate([`Map:${params.mapId}`]);
  return null;
};

export const getPaginatedMaps = (
  deps: MapsDependency,
  params: {
    /* amount of items to fetch */
    first: number;
    /* id of the item after which items should be fetched */
    cursor: null | { lastId: string };
    /* filter maps via title */
    titleNeedle: string | null;
  },
) => {
  auth.requireAdmin(deps);
  let allMaps = deps.maps.getAll();
  if (params.titleNeedle) {
    const titleNeedle = params.titleNeedle.toLowerCase();
    allMaps = allMaps.filter((map) =>
      map.title.toLowerCase().includes(titleNeedle),
    );
  }
  const lastId = params.cursor?.lastId;
  const index =
    lastId === undefined
      ? 0
      : allMaps.findIndex((map) => map.id === lastId) + 1;
  return allMaps.slice(index, index + params.first);
};

type MapImageUploadRegisterRecord = {
  id: string;
  fileExtension: string;
};

export type MapImageUploadRegister = Map<string, MapImageUploadRegisterRecord>;

type MapImageUploadRegisterDependency = {
  mapImageUploadRegister: MapImageUploadRegister;
  publicUrl: string;
  fileStoragePath: string;
};

export const createMapImageUploadRegister = (): MapImageUploadRegister =>
  new Map();

export type MapImageUploadRequestResult = {
  id: string;
  uploadUrl: string;
};

export const createMapImageUploadUrl = (
  deps: auth.SessionDependency & MapImageUploadRegisterDependency,
  params: { sha256: string; extension: string },
): MapImageUploadRequestResult => {
  auth.requireAdmin(deps);
  const key = `${params.sha256}_${randomUUID()}`;
  deps.mapImageUploadRegister.set(key, {
    id: key,
    fileExtension: params.extension,
  });
  return {
    uploadUrl: `${deps.publicUrl}/files/map-image/${key}.${params.extension}`,
    id: key,
  };
};

export type MapCreateError = {
  type: "error";
  reason: string;
};

export type MapCreateSuccess = {
  type: "success";
  createdMap: MapEntity;
};

export type MapCreateResult = MapCreateError | MapCreateSuccess;

export const mapCreate = async (
  deps: MapsDependency & MapImageUploadRegisterDependency,
  params: { mapImageUploadId: string; title: string },
): Promise<MapCreateResult> => {
  auth.requireAdmin(deps);
  const record = deps.mapImageUploadRegister.get(params.mapImageUploadId);
  if (record === undefined) {
    return {
      type: "error",
      reason: "Image upload does not exists.",
    };
  }

  const filePath = path.join(
    deps.fileStoragePath,
    "map-image",
    `${record.id}.${record.fileExtension}`,
  );

  if (!(await fs.pathExists(filePath))) {
    return {
      type: "error",
      reason: "Image has not been uploaded yet.",
    };
  }

  deps.mapImageUploadRegister.delete(params.mapImageUploadId);

  const createdMap = await deps.maps.createMap({
    title: params.title,
    fileExtension: record.fileExtension,
    filePath: filePath,
  });

  return {
    type: "success",
    createdMap,
  };
};

export const mapDelete = async (
  deps: MapsDependency,
  params: { mapId: string },
) => {
  auth.requireAdmin(deps);
  await deps.maps.deleteMap(params.mapId);
};

export type MapUpdateTitleResult = {
  updatedMap: MapEntity;
};

export const mapUpdateTitle = async (
  deps: MapWriteDependencies,
  params: { mapId: string; newTitle: string },
): Promise<MapUpdateTitleResult> => {
  auth.requireAdmin(deps);
  const updatedMap = await deps.maps.updateMapSettings(params.mapId, {
    title: params.newTitle,
  });
  await deps.liveQueryStore.invalidate([`Map:${updatedMap.id}`]);
  return { updatedMap };
};

export type MapUpdateGridResult = {
  updatedMap: MapEntity;
};

export const mapUpdateGrid = async (
  deps: MapWriteDependencies,
  params: {
    mapId: string;
    grid: MapGridEntity | null;
    showGrid: boolean;
    showGridToPlayers: boolean;
  },
): Promise<MapUpdateGridResult> => {
  auth.requireAdmin(deps);
  const updatedMap = await deps.maps.updateMapSettings(params.mapId, {
    grid: params.grid,
    showGrid: params.showGrid,
    showGridToPlayers: params.showGridToPlayers,
  });
  await deps.liveQueryStore.invalidate([`Map:${updatedMap.id}`]);
  return { updatedMap };
};

export const mapUpdateDisplayView = async (
  deps: MapWriteDependencies,
  params: { mapId: string; view: MapAreaEntity },
): Promise<MapEntity> => {
  auth.requireAdmin(deps);
  if (!(params.view.width > 0 && params.view.height > 0)) {
    throw new Error("The display view must have a positive size.");
  }
  const updatedMap = await deps.maps.updateMapSettings(params.mapId, {
    displayView: params.view,
  });
  await deps.liveQueryStore.invalidate([`Map:${updatedMap.id}`]);
  return updatedMap;
};

export const getActiveMap = (deps: MapsDependency & { settings: Settings }) => {
  auth.requireAuth(deps);
  const currentMapId = deps.settings.get("currentMapId");
  return currentMapId ? deps.maps.get(currentMapId) : null;
};

export const getMapById = (deps: MapsDependency, params: { mapId: string }) => {
  auth.requireAdmin(deps);
  return deps.maps.get(params.mapId);
};

export type MapPing = {
  id: string;
  x: number;
  y: number;
};

export type MapPubSubConfig = {
  mapPing: [id: string, mapPing: MapPing];
};
