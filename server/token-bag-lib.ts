import type { DatabaseSync } from "node:sqlite";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import * as db from "./token-bag-db";
import * as auth from "./auth";
import {
  toMapView,
  type MapEntity,
  type MapTokenChanges,
  type MapTokenEntity,
  type MapTokenSharedProps,
  type Maps,
} from "./maps";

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

const sharedTokenKeys = [
  "label",
  "color",
  "tokenImageId",
  "notes",
  "reference",
  "monsterId",
] as const satisfies ReadonlyArray<keyof MapTokenSharedProps>;

/** Matches the grid-relative sizes of the token panel: a token one cell wide leaves a margin to the cell borders. */
const DEFAULT_COLUMN_WIDTH = 150;
const CELL_FILL = 0.9;

const getCellRadius = (map: MapEntity) =>
  ((map.grid?.columnWidth ?? DEFAULT_COLUMN_WIDTH) / 2) * CELL_FILL;

const toSharedTokenProps = (item: TokenBagItemProps): MapTokenSharedProps => ({
  label: item.label,
  color: item.color,
  tokenImageId: item.tokenImageId,
  notes: item.notes,
  reference: item.noteReferenceId
    ? { type: "note", id: item.noteReferenceId }
    : null,
  monsterId: item.monsterId,
});

const withSharedTokenProps = (
  item: TokenBagItemModelType,
  shared: MapTokenSharedProps,
): TokenBagItemProps => ({
  ...item,
  label: shared.label,
  color: shared.color,
  tokenImageId: shared.tokenImageId,
  notes: shared.notes,
  noteReferenceId: shared.reference?.id ?? null,
  monsterId: shared.monsterId,
});

/** The map as it is read: unique tokens placed on it are resolved with the properties of their Token Bag items. */
export const getMapView = (deps: { db: DatabaseSync }, map: MapEntity) => {
  const sharedProps = new Map<string, MapTokenSharedProps | null>();
  return toMapView(map, (bagItemId) => {
    if (!sharedProps.has(bagItemId)) {
      const item = db.getTokenBagItemById(deps, bagItemId);
      sharedProps.set(
        bagItemId,
        item?.kind === "unique" ? toSharedTokenProps(item) : null,
      );
    }
    return sharedProps.get(bagItemId) ?? null;
  });
};

const requireMap = (maps: Maps, mapId: string) => {
  const map = maps.get(mapId);
  if (!map) {
    throw new Error(`Map with id "${mapId}" not found.`);
  }
  return map;
};

const requireMapToken = (
  deps: { db: DatabaseSync },
  map: MapEntity,
  tokenId: string,
) => {
  const token = getMapView(deps, map).tokens.find(
    (token) => token.id === tokenId,
  );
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

const getReferencingMapIds = (maps: Maps, bagItemId: string) =>
  maps.findBagItemReferences(bagItemId).map(({ map }) => map.id);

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
  return deps.maps.findBagItemReferences(id);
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

/** Creates an item; one created from a map token measures its size in grid cells of that map, and a unique one replaces the token with its placement. */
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
  const token = requireMapToken(deps, map, source.tokenId);
  const isPlacement = map.placements.some(
    (placement) => placement.id === token.id,
  );
  if (params.kind === "unique" && isPlacement) {
    throw new Error("The token is already a unique token.");
  }
  const id = db.createTokenBagItem(deps, {
    kind: params.kind,
    props: getBagItemPropsFromMapToken(map, token),
  });
  if (params.kind === "unique") {
    await deps.maps.replaceTokenWithPlacement(map.id, token.id, id);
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
  await invalidate(deps, getReferencingMapIds(deps.maps, item.id));
  return requireBagItem(deps, params.id);
};

/** Deletes the item; its placements become ordinary tokens with its current properties. */
export const deleteTokenBagItem = async (
  deps: WriteDependencies,
  params: { id: string },
) => {
  auth.requireAdmin(deps);
  const item = requireBagItem(deps, params.id);
  const mapIds =
    item.kind === "unique"
      ? await deps.maps.replacePlacementsWithTokens(
          item.id,
          toSharedTokenProps(item),
        )
      : await deps.maps.clearTemplateOfCopies(item.id);
  db.deleteTokenBagItem(deps, item.id);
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
  const radius = Math.round(item.sizeInCells * getCellRadius(map) * 100) / 100;

  if (item.kind === "unique") {
    const placed = map.placements.find(
      (placement) => placement.bagItemId === item.id,
    );
    if (placed) {
      await deps.maps.moveTokens(map.id, [
        { id: placed.id, x: params.x, y: params.y },
      ]);
    }
    const placement =
      placed ??
      (await deps.maps.addPlacement(map.id, {
        bagItemId: item.id,
        x: params.x,
        y: params.y,
        radius,
        rotation: 0,
        isVisibleForPlayers: item.isVisibleForPlayers,
        isMovableByPlayers: item.isMovableByPlayers,
        isLocked: item.isLocked,
      }));
    await invalidate(deps, [map.id]);
    return { mapTokenId: placement.id };
  }

  const shared = toSharedTokenProps(item);
  const { tokens } = await deps.maps.addTokens(map.id, [
    {
      ...shared,
      label: item.numberCopies
        ? `${item.label} ${getNextCopyNumber(map, item)}`.trim()
        : shared.label,
      x: params.x,
      y: params.y,
      radius,
      isVisibleForPlayers: item.isVisibleForPlayers,
      isMovableByPlayers: item.isMovableByPlayers,
      isLocked: item.isLocked,
      bagItemId: item.id,
    },
  ]);
  await invalidate(deps, [map.id]);
  return { mapTokenId: tokens[0].id };
};

/** Detaches a token from the bag; a unique token's placement becomes an ordinary token with its current properties. */
export const unlinkMapToken = async (
  deps: WriteDependencies,
  params: { mapId: string; tokenId: string },
) => {
  auth.requireAdmin(deps);
  const map = requireMap(deps.maps, params.mapId);
  const placement = map.placements.find(
    (placement) => placement.id === params.tokenId,
  );
  if (placement) {
    await deps.maps.replacePlacementsWithTokens(
      placement.bagItemId,
      toSharedTokenProps(requireBagItem(deps, placement.bagItemId)),
      { mapId: map.id, placementId: placement.id },
    );
  } else {
    requireMapToken(deps, map, params.tokenId);
    await deps.maps.updateToken(map.id, params.tokenId, { bagItemId: null });
  }
  await invalidate(deps, [map.id]);
};

const pickSharedChanges = (
  changes: MapTokenChanges,
): Partial<MapTokenSharedProps> | null => {
  const entries = sharedTokenKeys
    .filter((key) => changes[key] !== undefined)
    .map((key) => [key, changes[key]]);
  return entries.length ? Object.fromEntries(entries) : null;
};

/**
 * Applies DM changes to map tokens. Placements of unique tokens keep their own
 * properties on the map and write the shared ones to their Token Bag item.
 * The caller must have checked that the viewer is the DM.
 */
export const updateMapTokens = async (
  deps: TokenBagSyncDependencies,
  params: {
    mapId: string;
    tokenIds: ReadonlySet<string>;
    changes: MapTokenChanges;
  },
) => {
  const map = requireMap(deps.maps, params.mapId);
  await deps.maps.updateTokens(map.id, params.tokenIds, params.changes);

  const shared = pickSharedChanges(params.changes);
  const bagItemIds = new Set(
    shared
      ? map.placements
          .filter((placement) => params.tokenIds.has(placement.id))
          .map((placement) => placement.bagItemId)
      : [],
  );
  if (!shared || bagItemIds.size === 0) {
    await deps.liveQueryStore.invalidate([`Map:${map.id}`]);
    return;
  }
  const affectedMapIds = [map.id];
  for (const bagItemId of bagItemIds) {
    const item = db.getTokenBagItemById(deps, bagItemId);
    if (!item) continue;
    db.updateTokenBagItem(deps, {
      id: item.id,
      props: withSharedTokenProps(item, {
        ...toSharedTokenProps(item),
        ...shared,
      }),
    });
    affectedMapIds.push(...getReferencingMapIds(deps.maps, item.id));
  }
  await invalidate(deps, affectedMapIds);
};
