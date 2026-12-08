import type { DatabaseSync } from "node:sqlite";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import * as db from "./token-bag-db";
import * as auth from "./auth";
import type { MapEntity, MapTokenChanges, MapTokenEntity, Maps } from "./maps";

export type TokenBagItemModelType = db.TokenBagItemModelType;
export type TokenBagItemKind = db.TokenBagItemKind;
export type TokenBagItemProps = db.TokenBagItemProps;

/** Dependencies of writes whose caller has already checked that the viewer is the DM. */
export type TokenBagSyncDependencies = {
  db: DatabaseSync;
  maps: Maps;
  liveQueryStore: Pick<InMemoryLiveQueryStore, "invalidate">;
};

type ReadDependencies = {
  db: DatabaseSync;
  maps: Maps;
} & auth.SessionDependency;
type WriteDependencies = TokenBagSyncDependencies & auth.SessionDependency;

export const TOKEN_BAG_ITEMS_QUERY_KEY = "Query.tokenBagItems";

/** The map token properties a unique token shares across all maps. */
const sharedTokenKeys = [
  "label",
  "color",
  "tokenImageId",
  "notes",
  "reference",
  "monsterId",
] as const;

type SharedTokenProps = Pick<MapTokenEntity, (typeof sharedTokenKeys)[number]>;

/** Matches the grid-relative sizes of the token panel: a token one cell wide leaves a margin to the cell borders. */
const DEFAULT_COLUMN_WIDTH = 150;
const CELL_FILL = 0.9;

const getCellRadius = (map: MapEntity) =>
  ((map.grid?.columnWidth ?? DEFAULT_COLUMN_WIDTH) / 2) * CELL_FILL;

const toSharedTokenProps = (item: TokenBagItemProps): SharedTokenProps => ({
  label: item.label,
  color: item.color,
  tokenImageId: item.tokenImageId,
  notes: item.notes,
  reference: item.noteReferenceId
    ? { type: "note", id: item.noteReferenceId }
    : null,
  monsterId: item.monsterId,
});

const requireMap = (maps: Maps, mapId: string) => {
  const map = maps.get(mapId);
  if (!map) {
    throw new Error(`Map with id "${mapId}" not found.`);
  }
  return map;
};

const requireMapToken = (map: MapEntity, tokenId: string) => {
  const token = map.tokens.find((token) => token.id === tokenId);
  if (!token) {
    throw new Error(
      `Token with id "${tokenId}" does not exist on map with id "${map.id}".`,
    );
  }
  return token;
};

const requireBagItem = (deps: { db: DatabaseSync }, id: string) => {
  const item = db.getTokenBagItemById(deps, id);
  if (!item) {
    throw new Error(`Token Bag item with id "${id}" not found.`);
  }
  return item;
};

const invalidate = async (
  deps: TokenBagSyncDependencies,
  mapIds: Iterable<string>,
) => {
  await deps.liveQueryStore.invalidate([
    TOKEN_BAG_ITEMS_QUERY_KEY,
    ...[...new Set(mapIds)].map((mapId) => `Map:${mapId}`),
  ]);
};

export const isTypeOfTokenBagItem = (
  value: unknown,
): value is TokenBagItemModelType =>
  typeof value === "object" &&
  value !== null &&
  "kind" in value &&
  "sizeInCells" in value;

export const getTokenBagItems = (
  deps: ReadDependencies,
  params: { titleFilter: string | null },
) => {
  auth.requireAdmin(deps);
  return db.getTokenBagItems(deps, params);
};

export const getTokenBagItemById = (deps: ReadDependencies, id: string) => {
  auth.requireAdmin(deps);
  return db.getTokenBagItemById(deps, id);
};

export const getPlacements = (deps: ReadDependencies, id: string) => {
  auth.requireAdmin(deps);
  return deps.maps.findTokensByBagItemId(id);
};

const getBagItemPropsFromMapToken = (
  map: MapEntity,
  token: MapTokenEntity,
): TokenBagItemProps => ({
  title: token.label.trim() || "Token",
  label: token.label,
  color: token.color,
  sizeInCells: Math.round((token.radius / getCellRadius(map)) * 100) / 100,
  tokenImageId: token.tokenImageId,
  notes: token.notes,
  noteReferenceId: token.reference?.id ?? null,
  monsterId: token.monsterId,
  isVisibleForPlayers: token.isVisibleForPlayers,
  isMovableByPlayers: token.isMovableByPlayers,
  isLocked: token.isLocked,
  numberCopies: false,
});

/** Creates an item; one created from a map token measures its size in grid cells of that map, and a unique one is linked to it. */
export const createTokenBagItem = async (
  deps: WriteDependencies,
  params: {
    kind: TokenBagItemKind;
    source:
      | { type: "props"; props: TokenBagItemProps }
      | { type: "mapToken"; mapId: string; tokenId: string };
  },
) => {
  auth.requireAdmin(deps);
  const { source } = params;
  if (source.type === "props") {
    const id = db.createTokenBagItem(deps, {
      kind: params.kind,
      props: source.props,
    });
    await invalidate(deps, []);
    return requireBagItem(deps, id);
  }

  const map = requireMap(deps.maps, source.mapId);
  const token = requireMapToken(map, source.tokenId);
  const id = db.createTokenBagItem(deps, {
    kind: params.kind,
    props: getBagItemPropsFromMapToken(map, token),
  });
  if (params.kind === "unique") {
    await deps.maps.updateToken(map.id, token.id, { bagItemId: id });
  }
  await invalidate(deps, [map.id]);
  return requireBagItem(deps, id);
};

export const updateTokenBagItem = async (
  deps: WriteDependencies,
  params: { id: string; props: TokenBagItemProps },
) => {
  auth.requireAdmin(deps);
  const item = requireBagItem(deps, params.id);
  db.updateTokenBagItem(deps, { id: item.id, props: params.props });
  const mapIds =
    item.kind === "unique"
      ? await deps.maps.updateTokensByBagItemId(
          item.id,
          toSharedTokenProps(params.props),
        )
      : // Copies of a template only show its title.
        deps.maps.findTokensByBagItemId(item.id).map(({ map }) => map.id);
  await invalidate(deps, mapIds);
  return requireBagItem(deps, params.id);
};

/** Deletes the item; tokens linked to it keep their current properties. */
export const deleteTokenBagItem = async (
  deps: WriteDependencies,
  params: { id: string },
) => {
  auth.requireAdmin(deps);
  requireBagItem(deps, params.id);
  const mapIds = await deps.maps.updateTokensByBagItemId(params.id, {
    bagItemId: null,
  });
  db.deleteTokenBagItem(deps, params.id);
  await invalidate(deps, mapIds);
};

const getNextCopyNumber = (
  map: MapEntity,
  item: TokenBagItemModelType,
): number => {
  let highest = 0;
  for (const token of map.tokens) {
    if (token.bagItemId !== item.id) continue;
    const match = token.label.slice(item.label.length).match(/^\s*(\d+)$/);
    if (token.label.startsWith(item.label) && match) {
      highest = Math.max(highest, Number(match[1]));
    }
  }
  return highest + 1;
};

/**
 * Takes an item out of the bag onto a map and returns the id of the map token.
 * A template creates an independent copy; a unique token already on the map is moved instead.
 */
export const placeTokenBagItem = async (
  deps: WriteDependencies,
  params: { id: string; mapId: string; x: number; y: number },
): Promise<{ mapTokenId: string }> => {
  auth.requireAdmin(deps);
  const item = requireBagItem(deps, params.id);
  const map = requireMap(deps.maps, params.mapId);

  if (item.kind === "unique") {
    const placed = map.tokens.find((token) => token.bagItemId === item.id);
    if (placed) {
      await deps.maps.moveTokens(map.id, [
        { id: placed.id, x: params.x, y: params.y },
      ]);
      await invalidate(deps, [map.id]);
      return { mapTokenId: placed.id };
    }
  }

  const shared = toSharedTokenProps(item);
  const label =
    item.kind === "template" && item.numberCopies
      ? `${item.label} ${getNextCopyNumber(map, item)}`.trim()
      : shared.label;

  const { tokens } = await deps.maps.addTokens(map.id, [
    {
      ...shared,
      label,
      x: params.x,
      y: params.y,
      radius: Math.round(item.sizeInCells * getCellRadius(map) * 100) / 100,
      isVisibleForPlayers: item.isVisibleForPlayers,
      isMovableByPlayers: item.isMovableByPlayers,
      isLocked: item.isLocked,
      bagItemId: item.id,
    },
  ]);
  await invalidate(deps, [map.id]);
  return { mapTokenId: tokens[0].id };
};

export const unlinkMapToken = async (
  deps: WriteDependencies,
  params: { mapId: string; tokenId: string },
) => {
  auth.requireAdmin(deps);
  requireMapToken(requireMap(deps.maps, params.mapId), params.tokenId);
  await deps.maps.updateToken(params.mapId, params.tokenId, {
    bagItemId: null,
  });
  await invalidate(deps, [params.mapId]);
};

const pickSharedChanges = (
  changes: MapTokenChanges,
): Partial<SharedTokenProps> | null => {
  const entries = sharedTokenKeys
    .filter((key) => changes[key] !== undefined)
    .map((key) => [key, changes[key]]);
  return entries.length ? Object.fromEntries(entries) : null;
};

const omitSharedChanges = (changes: MapTokenChanges): MapTokenChanges =>
  Object.fromEntries(
    Object.entries(changes).filter(
      ([key]) => !(sharedTokenKeys as ReadonlyArray<string>).includes(key),
    ),
  );

/**
 * Applies DM changes to map tokens. Changes to the shared properties of unique
 * tokens are written to their Token Bag item and every map they are on.
 * The caller must have checked that the viewer is the DM.
 */
export const updateMapTokensSyncingBag = async (
  deps: TokenBagSyncDependencies,
  params: {
    mapId: string;
    tokenIds: ReadonlySet<string>;
    changes: MapTokenChanges;
  },
) => {
  const map = requireMap(deps.maps, params.mapId);
  const shared = pickSharedChanges(params.changes);
  const uniqueItems = new Map<string, TokenBagItemModelType>();
  const uniqueTokenIds = new Set<string>();
  if (shared) {
    for (const token of map.tokens) {
      if (!params.tokenIds.has(token.id) || !token.bagItemId) continue;
      const item = db.getTokenBagItemById(deps, token.bagItemId);
      if (item?.kind === "unique") {
        uniqueItems.set(item.id, item);
        uniqueTokenIds.add(token.id);
      }
    }
  }

  const otherTokenIds = new Set(
    [...params.tokenIds].filter((id) => !uniqueTokenIds.has(id)),
  );
  await deps.maps.updateTokens(map.id, otherTokenIds, params.changes);
  if (uniqueTokenIds.size === 0) {
    await deps.liveQueryStore.invalidate([`Map:${map.id}`]);
    return;
  }

  await deps.maps.updateTokens(
    map.id,
    uniqueTokenIds,
    omitSharedChanges(params.changes),
  );
  const affectedMapIds = [map.id];
  for (const item of uniqueItems.values()) {
    const next = { ...toSharedTokenProps(item), ...shared };
    db.updateTokenBagItem(deps, {
      id: item.id,
      props: {
        ...item,
        label: next.label,
        color: next.color,
        tokenImageId: next.tokenImageId,
        notes: next.notes,
        noteReferenceId: next.reference?.id ?? null,
        monsterId: next.monsterId,
      },
    });
    affectedMapIds.push(
      ...(await deps.maps.updateTokensByBagItemId(item.id, next)),
    );
  }
  await invalidate(deps, affectedMapIds);
};
