import { APIRequestContext, expect } from "@playwright/test";

export type MapToken = {
  id: string;
  x: number;
  y: number;
  radius: number;
  label: string;
  isVisibleForPlayers: boolean;
  isLocked: boolean;
  tokenImageId: string | null;
  notes: string;
  monsterId: string | null;
  bagItemId: string | null;
  reference: { type: string; id: string } | null;
};

export type StoredMap = {
  id: string;
  title: string;
  showGrid: boolean;
  showGridToPlayers: boolean;
  grid: null | { columnWidth: number; columnHeight: number };
  fogProgressPath: string | null;
  fogLivePath: string | null;
  tokens: Array<MapToken>;
};

export const listMaps = async (request: APIRequestContext) => {
  const response = await request.get("/api/map");
  expect(response.ok()).toBe(true);
  const body = await response.json();
  return body.data as { currentMapId: string | null; maps: Array<StoredMap> };
};

export const getMap = async (request: APIRequestContext, mapId: string) => {
  const response = await request.get(`/api/map/${mapId}`);
  expect(response.ok()).toBe(true);
  return (await response.json()).data as StoredMap;
};

export const findMapByTitle = async (
  request: APIRequestContext,
  title: string,
) => {
  const { maps } = await listMaps(request);
  const map = maps.find((map) => map.title === title);
  expect(map, `map "${title}" exists`).toBeDefined();
  return map!;
};

export const getActiveMap = async (request: APIRequestContext) => {
  const response = await request.get("/api/active-map");
  expect(response.ok()).toBe(true);
  return (await response.json()).data.activeMap as StoredMap | null;
};

export const setActiveMap = async (
  request: APIRequestContext,
  mapId: string,
) => {
  const response = await request.post("/api/active-map", { data: { mapId } });
  expect(response.ok()).toBe(true);
};

export const uniqueTitle = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}`;
