import { z } from "zod";
import * as Relay from "./relay-spec";
import { t } from "../types-factory";
import * as lib from "../../map-lib";
import {
  MapAreaEntity,
  MapEntity,
  MapGridEntity,
  MapTokenEntity,
} from "../../maps";
import type { MapImageInfo, TileManifest } from "../../map-tiles";
import { decodeImageId, GraphQLTokenImageType } from "./token-image";
import { getTokenImageById } from "../../token-image-lib";
import { getMapView, getTokenBagItemById } from "../../token-bag-lib";
import { GraphQLTokenBagItemType } from "./token-bag";
import { randomUUID } from "crypto";
import {
  GraphQLCompendiumEditionType,
  GraphQLCompendiumMonsterType,
} from "./compendium";
import { getMonsterById } from "../../compendium/compendium-lib";

const GraphQLMapTokenUpdateManyPropertiesInput = t.inputObjectType({
  name: "MapTokenUpdateManyPropertiesInput",
  description:
    "The properties on the tokens that should be updated. Properties that are not provided will remain untouched.",
  fields: () => ({
    color: {
      type: t.String,
      description:
        "Color to be updated. Will not be updated if null is provided.",
    },
    isVisibleForPlayers: {
      type: t.Boolean,
      description:
        "Color to be updated. Will not be updated if null is provided.",
    },
    isMovableByPlayers: {
      type: t.Boolean,
      description:
        "Color to be updated. Will not be updated if null is provided.",
    },
    tokenImageId: {
      type: t.ID,
      description:
        "Token image id to be updated. Will be updated if null is provided.",
    },
    rotation: {
      type: t.Float,
      description:
        "Rotation to be updated. Will not be updated if null is provided.",
    },
    label: {
      type: t.String,
      description:
        "Label to be updated. Will not be updated if null is provided.",
    },
    radius: {
      type: t.Float,
      description:
        "Radius to be updated. Will not be updated if null is provided.",
    },
    monsterId: {
      type: t.String,
      description:
        "Uid of the compendium monster to link. Will be unlinked if null is provided.",
    },
  }),
});

const GraphQLMapTokenUpdateManyInput = t.inputObjectType({
  name: "MapTokenUpdateManyInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
      description: "The id of the map the token belong to.",
    },
    tokenIds: {
      type: t.NonNullInput(t.ListInput(t.NonNullInput(t.ID))),
      description: "The token ids that should be updated.",
    },
    properties: {
      type: t.NonNullInput(GraphQLMapTokenUpdateManyPropertiesInput),
      description:
        "The properties that should be updated on the affected tokens.",
    },
  }),
});

const GraphQLMapTokenMoveManyTokenInput = t.inputObjectType({
  name: "MapTokenMoveManyTokenInput",
  fields: () => ({
    id: t.arg(t.NonNullInput(t.ID)),
    x: t.arg(t.NonNullInput(t.Float)),
    y: t.arg(t.NonNullInput(t.Float)),
  }),
});

const GraphQLMapTokenMoveManyInput = t.inputObjectType({
  name: "MapTokenMoveManyInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
      description: "The id of the map the tokens belong to.",
    },
    tokens: {
      type: t.NonNullInput(
        t.ListInput(t.NonNullInput(GraphQLMapTokenMoveManyTokenInput)),
      ),
      description: "The tokens and their new positions.",
    },
  }),
});

const GraphQLMapTokenRemoveManyInput = t.inputObjectType({
  name: "MapTokenRemoveManyInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
      description: "The id of the map the token belong to.",
    },
    tokenIds: {
      type: t.NonNullInput(t.ListInput(t.NonNullInput(t.ID))),
      description: "The ids of the token that should be removed.",
    },
  }),
});

const GraphQLMapTokenAddManyTokenInput = t.inputObjectType({
  name: "MapTokenAddManyTokenInput",
  fields: () => ({
    x: t.arg(t.NonNullInput(t.Float)),
    y: t.arg(t.NonNullInput(t.Float)),
    color: t.arg(t.NonNullInput(t.String)),
    label: t.arg(t.NonNullInput(t.String)),
    radius: t.arg(t.Float),
    rotation: t.arg(t.Float),
    isVisibleForPlayers: t.arg(t.Boolean),
    isMovableByPlayers: t.arg(t.Boolean),
    isLocked: t.arg(t.Boolean),
    tokenImageId: t.arg(t.ID),
    notes: t.arg(t.String),
    monsterId: t.arg(t.String),
  }),
});

const GraphQLMapTokenAddManyInput = t.inputObjectType({
  name: "MapTokenAddManyInput",
  fields: () => ({
    mapId: t.arg(t.NonNullInput(t.ID)),
    tokens: t.arg(
      t.NonNullInput(
        t.ListInput(t.NonNullInput(GraphQLMapTokenAddManyTokenInput)),
      ),
    ),
  }),
});

const GraphQLMapCreateInput = t.inputObjectType({
  name: "MapCreateInput",
  fields: () => ({
    mapImageUploadId: t.arg(
      t.NonNullInput(t.ID),
      "The id of the map upload request received via 'Mutation.mapImageRequestUpload'.",
    ),
    title: t.arg(t.NonNullInput(t.String)),
  }),
});

const GraphQLMapImageRequestUploadInputType = t.inputObjectType({
  name: "MapImageRequestUploadInput",
  fields: () => ({
    sha256: {
      type: t.NonNullInput(t.String),
      description:
        "The SHA256 of the file that is going to be uploaded in hexadecimal form.",
    },
    extension: {
      type: t.NonNullInput(t.String),
      description: "The extension of the file thats is going to be uploaded.",
    },
  }),
});

const GraphQLMapImageRequestUploadResultType =
  t.objectType<lib.MapImageUploadRequestResult>({
    name: "MapImageRequestUploadResult",
    fields: () => [
      t.field({
        name: "id",
        description: "The id of the map image upload request.",
        type: t.NonNull(t.ID),
      }),
      t.field({
        name: "uploadUrl",
        description: "The URL that should be used for uploading the image",
        type: t.NonNull(t.String),
      }),
    ],
  });

const GraphQLMapCreateErrorType = t.objectType<lib.MapCreateError>({
  name: "MapCreateError",
  fields: () => [
    t.field({
      name: "reason",
      type: t.String,
      description: "The reason on why the map creation failed.",
    }),
  ],
});

const GraphQLMapCreateSuccess = t.objectType<lib.MapCreateSuccess>({
  name: "MapCreateSuccess",
  fields: () => [
    t.field({
      name: "createdMap",
      type: t.NonNull(GraphQLMapType),
    }),
  ],
});

const GraphQLMapCreateResult = t.unionType<lib.MapCreateResult>({
  name: "MapCreateResult",
  types: [GraphQLMapCreateErrorType, GraphQLMapCreateSuccess],
  resolveType: (source) => {
    switch (source.type) {
      case "error":
        return GraphQLMapCreateErrorType;
      case "success":
        return GraphQLMapCreateSuccess;
    }
  },
});

const GraphQLMapDeleteInput = t.inputObjectType({
  name: "MapDeleteInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.String),
      description: "The id of the map that should be deleted.",
    },
  }),
});

const GraphQLMapUpdateTitleResultType = t.objectType<lib.MapUpdateTitleResult>({
  name: "MapUpdateTitleResult",
  fields: () => [
    t.field({
      name: "updatedMap",
      type: t.NonNull(GraphQLMapType),
    }),
  ],
});

const GraphQLMapUpdateTitleInputType = t.inputObjectType({
  name: "MapUpdateTitleInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
    },
    newTitle: {
      type: t.NonNullInput(t.String),
    },
  }),
});

const GraphQLMapUpdateGridResultType = t.objectType<lib.MapUpdateGridResult>({
  name: "MapUpdateGridResult",
  fields: () => [
    t.field({
      name: "updatedMap",
      type: t.NonNull(GraphQLMapType),
    }),
  ],
});

const GraphQLGridInputType = t.inputObjectType({
  name: "GridInput",
  fields: () => ({
    color: {
      type: t.NonNullInput(t.String),
    },
    offsetX: { type: t.NonNullInput(t.Float) },
    offsetY: { type: t.NonNullInput(t.Float) },
    columnWidth: { type: t.NonNullInput(t.Float) },
    columnHeight: { type: t.NonNullInput(t.Float) },
  }),
});

const GraphQLMapUpdateGridInputType = t.inputObjectType({
  name: "MapUpdateGridInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
    },
    grid: {
      type: t.NonNullInput(GraphQLGridInputType),
    },
    showGrid: {
      type: t.NonNullInput(t.Boolean),
    },
    showGridToPlayers: {
      type: t.NonNullInput(t.Boolean),
    },
  }),
});

const GraphQLMapUpdateDisplayViewInputType = t.inputObjectType({
  name: "MapUpdateDisplayViewInput",
  fields: () => ({
    mapId: { type: t.NonNullInput(t.ID) },
    x: { type: t.NonNullInput(t.Float) },
    y: { type: t.NonNullInput(t.Float) },
    width: { type: t.NonNullInput(t.Float) },
    height: { type: t.NonNullInput(t.Float) },
  }),
});

const GraphQLMapUpdateDisplayViewResultType = t.objectType<MapEntity>({
  name: "MapUpdateDisplayViewResult",
  fields: () => [
    t.field({
      name: "updatedMap",
      type: t.NonNull(GraphQLMapType),
      resolve: (map) => map,
    }),
  ],
});

const GraphQLMapPingInputType = t.inputObjectType({
  name: "MapPingInput",
  fields: () => ({
    mapId: {
      type: t.NonNullInput(t.ID),
    },
    x: {
      type: t.NonNullInput(t.Float),
    },
    y: {
      type: t.NonNullInput(t.Float),
    },
  }),
});

export const mutationFields = [
  t.field({
    name: "mapTokenUpdateMany",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenUpdateManyInput)),
    },
    resolve: (_, { input }, context) =>
      lib.updateManyMapToken(context, {
        mapId: input.mapId,
        tokenIds: new Set(input.tokenIds),
        props: {
          color: input.properties.color ?? undefined,
          isVisibleForPlayers:
            input.properties.isVisibleForPlayers ?? undefined,
          isMovableByPlayers: input.properties.isMovableByPlayers ?? undefined,
          tokenImageId: input.properties.tokenImageId,
          rotation: input.properties.rotation ?? undefined,
          label: input.properties.label ?? undefined,
          radius: input.properties.radius ?? undefined,
          monsterId: input.properties.monsterId,
        },
      }),
  }),
  t.field({
    name: "mapTokenMoveMany",
    description: "Move several tokens of a map at once.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenMoveManyInput)),
    },
    resolve: (_, { input }, context) => lib.moveManyMapToken(context, input),
  }),
  t.field({
    name: "mapTokenRemoveMany",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenRemoveManyInput)),
    },
    resolve: (_, { input }, context) =>
      lib.removeManyMapToken(context, {
        mapId: input.mapId,
        tokenIds: new Set(input.tokenIds),
      }),
  }),
  t.field({
    name: "mapTokenAddMany",
    description: "Add token to a map",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenAddManyInput)),
    },
    resolve: (_, { input }, context) =>
      lib.addManyMapToken(context, {
        mapId: input.mapId,
        tokenProps: input.tokens,
      }),
  }),
  t.field({
    name: "mapImageRequestUpload",
    description: "Request the upload of a token image.",
    type: t.NonNull(GraphQLMapImageRequestUploadResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapImageRequestUploadInputType)),
    },
    resolve: (_, { input }, context) =>
      lib.createMapImageUploadUrl(context, input),
  }),
  t.field({
    name: "mapCreate",
    description: "Create a new map.",
    type: t.NonNull(GraphQLMapCreateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapCreateInput)),
    },
    resolve: (_, { input }, context) => lib.mapCreate(context, input),
  }),
  t.field({
    name: "mapDelete",
    description: "Delete a map.",
    type: t.NonNull(t.Boolean),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapDeleteInput)),
    },
    resolve: (_, { input }, context) =>
      lib.mapDelete(context, input).then(() => true),
  }),
  t.field({
    name: "mapUpdateTitle",
    description: "Update the title of a map.",
    type: t.NonNull(GraphQLMapUpdateTitleResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapUpdateTitleInputType)),
    },
    resolve: (_, { input }, context) => lib.mapUpdateTitle(context, input),
  }),
  t.field({
    name: "mapUpdateGrid",
    description: "Update the grid of a map.",
    type: t.NonNull(GraphQLMapUpdateGridResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapUpdateGridInputType)),
    },
    resolve: (_, { input }, context) => lib.mapUpdateGrid(context, input),
  }),
  t.field({
    name: "mapUpdateDisplayView",
    description: "Show an area of the map on the table displays.",
    type: t.NonNull(GraphQLMapUpdateDisplayViewResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapUpdateDisplayViewInputType)),
    },
    resolve: (_, { input: { mapId, ...view } }, context) =>
      lib.mapUpdateDisplayView(context, { mapId, view }),
  }),
  t.field({
    name: "mapPing",
    description: "Ping a point on the map.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapPingInputType)),
    },
    resolve: (_, args, context) => {
      context.pubSub.publish("mapPing", args.input.mapId, {
        x: args.input.x,
        y: args.input.y,
        id: randomUUID(),
      });
      return null;
    },
  }),
];

const GraphQLMapGridType = t.objectType<MapGridEntity>({
  name: "MapGrid",
  fields: () => [
    t.field({
      name: "color",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "offsetX",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "offsetY",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "columnWidth",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "columnHeight",
      type: t.NonNull(t.Float),
    }),
  ],
});

const GraphQLMapAreaType = t.objectType<MapAreaEntity>({
  name: "MapArea",
  description: "An area of the map in image pixels.",
  fields: () => [
    t.field({
      name: "x",
      description: "The left edge.",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "y",
      description: "The top edge.",
      type: t.NonNull(t.Float),
    }),
    t.field({ name: "width", type: t.NonNull(t.Float) }),
    t.field({ name: "height", type: t.NonNull(t.Float) }),
  ],
});

const GraphQLMapTokenType = t.objectType<MapTokenEntity>({
  name: "MapToken",
  description: "A token on the map.",
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
    }),
    t.field({
      name: "x",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "y",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "rotation",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "radius",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "color",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "label",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "isVisibleForPlayers",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "isMovableByPlayers",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "isLocked",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "tokenImage",
      type: GraphQLTokenImageType,
      resolve: (source, _, context) =>
        source.tokenImageId
          ? getTokenImageById(context, decodeImageId(source.tokenImageId))
          : null,
    }),
    t.field({
      name: "referenceId",
      type: t.ID,
      resolve: (source) => source.reference?.id ?? null,
    }),
    t.field({
      name: "notes",
      description: "Free text only visible to the DM. Is 'null' for players.",
      type: t.String,
      resolve: (source, _, context) =>
        context.session.role === "admin" ? source.notes : null,
    }),
    t.field({
      name: "monsterId",
      description:
        "Uid of the linked compendium monster. Is 'null' for players.",
      type: t.String,
      resolve: (source, _, context) =>
        context.session.role === "admin" ? source.monsterId : null,
    }),
    t.field({
      name: "monster",
      description:
        "The linked compendium monster, if it is imported. Is 'null' for players.",
      type: GraphQLCompendiumMonsterType,
      args: { edition: t.arg(GraphQLCompendiumEditionType) },
      resolve: (source, args, context) =>
        context.session.role === "admin" && source.monsterId
          ? getMonsterById(context, source.monsterId, args.edition ?? null)
          : null,
    }),
    t.field({
      name: "tokenBagItem",
      description:
        "The Token Bag item this token is linked to or was copied from. Is 'null' for players.",
      type: GraphQLTokenBagItemType,
      resolve: (source, _, context) =>
        context.session.role === "admin" && source.bagItemId
          ? getTokenBagItemById(context, source.bagItemId)
          : null,
    }),
  ],
});

const GraphQLMapImageTilesType = t.objectType<
  TileManifest & { baseUrl: string }
>({
  name: "MapImageTiles",
  description:
    "A DeepZoom tile pyramid of the map image. Tiles are located at `{baseUrl}/{level}/{column}_{row}.{format}`; level `maxLevel` has the full resolution and each level below halves it.",
  fields: () => [
    t.field({ name: "baseUrl", type: t.NonNull(t.String) }),
    t.field({ name: "tileSize", type: t.NonNull(t.Int) }),
    t.field({
      name: "overlap",
      description: "Pixels each tile shares with its neighbours.",
      type: t.NonNull(t.Int),
    }),
    t.field({ name: "minLevel", type: t.NonNull(t.Int) }),
    t.field({ name: "maxLevel", type: t.NonNull(t.Int) }),
    t.field({ name: "format", type: t.NonNull(t.String) }),
  ],
});

const GraphQLMapImageType = t.objectType<MapImageInfo & { mapId: string }>({
  name: "MapImage",
  fields: () => [
    t.field({ name: "width", type: t.NonNull(t.Int) }),
    t.field({ name: "height", type: t.NonNull(t.Int) }),
    t.field({
      name: "version",
      description: "Changes whenever the image content changes.",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "tiles",
      description: "Is 'null' while the tiles are being generated.",
      type: GraphQLMapImageTilesType,
      resolve: (source, _, context) =>
        source.tiles
          ? {
              ...source.tiles,
              baseUrl: `${context.publicUrl}/api/map/${source.mapId}/tiles/${source.version}`,
            }
          : null,
    }),
  ],
});

const GraphQLMapType = t.objectType<MapEntity>({
  name: "Map",
  description: "A map entity.",
  fields: () => [
    t.field({
      name: "id",
      description: "The unique ID of a map.",
      type: t.NonNull(t.ID),
    }),
    t.field({
      name: "title",
      description: "The title of the map.",
      type: t.NonNull(t.String),
    }),
    t.field({
      name: "mapImageUrl",
      description: "The URL of the map image.",
      type: t.NonNull(t.String),
      resolve: (source, _, context) =>
        `${context.publicUrl}/api/map/${
          source.id
        }/map?authorization=${encodeURIComponent(
          (context.session.role === "admin"
            ? process.env["DM_PASSWORD"]
            : context.session.role === "user"
              ? process.env["PC_PASSWORD"]
              : null) ?? "",
        )}`,
    }),
    t.field({
      name: "mapImage",
      description: "Is 'null' if the server cannot read the map image.",
      type: GraphQLMapImageType,
      resolve: async (source, _, context) => {
        const info = await context.maps.getMapImage(source);
        return info ? { ...info, mapId: source.id } : null;
      },
    }),
    t.field({
      name: "fogProgressImageUrl",
      description:
        "The URL of the fog progress image that is only accessible to the DM.",
      type: t.String,
      resolve: (source, _, context) =>
        `${context.publicUrl}/api/map/${
          source.id
        }/fog?authorization=${encodeURIComponent(
          (context.session.role === "admin"
            ? process.env["DM_PASSWORD"]
            : context.session.role === "user"
              ? process.env["PC_PASSWORD"]
              : null) ?? "",
        )}&cache_buster=${source.fogProgressRevision}`,
    }),
    t.field({
      name: "fogLiveImageUrl",
      description: "The URL of the fog live image, that is shown to players.",
      type: t.String,
      resolve: (source, _, context) =>
        `${context.publicUrl}/api/map/${
          source.id
        }/fog-live?authorization=${encodeURIComponent(
          (context.session.role === "admin"
            ? process.env["DM_PASSWORD"]
            : context.session.role === "user"
              ? process.env["PC_PASSWORD"]
              : null) ?? "",
        )}&cache_buster=${source.fogLiveRevision}`,
    }),
    t.field({
      name: "grid",
      description:
        "The grid of the map. Is 'null' if no grid has been configured.",
      type: GraphQLMapGridType,
    }),
    t.field({
      name: "showGrid",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "showGridToPlayers",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "displayView",
      description:
        "The area shown on table displays. Is 'null' until the DM shows one.",
      type: GraphQLMapAreaType,
    }),
    t.field({
      name: "tokens",
      type: t.NonNull(t.List(t.NonNull(GraphQLMapTokenType))),
      resolve: (source, _, context) => {
        const { tokens } = getMapView(context, source);
        return context.session.role === "admin"
          ? tokens
          : tokens.filter((token) => token.isVisibleForPlayers);
      },
    }),
  ],
});

type MapEdgeType = {
  cursor: string;
  node: MapEntity;
};

type NoteConnectionType = {
  edges: Array<MapEdgeType>;
  pageInfo: {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    startCursor: string;
    endCursor: string;
  };
};

const GraphQLMapEdgeType = t.objectType<MapEdgeType>({
  name: "MapEdge",
  fields: () => [
    t.field({
      name: "cursor",
      type: t.NonNull(t.String),
      resolve: (edge) => edge.cursor,
    }),
    t.field({
      name: "node",
      type: t.NonNull(GraphQLMapType),
      resolve: (edge) => edge.node,
    }),
  ],
});

const GraphQLMapsConnectionType = t.objectType<NoteConnectionType>({
  name: "MapsConnection",
  description: "A connection of maps.",
  fields: () => [
    t.field({
      name: "edges",
      type: t.NonNull(t.List(t.NonNull(GraphQLMapEdgeType))),
      resolve: (connection) => connection.edges,
    }),
    t.field({
      name: "pageInfo",
      type: t.NonNull(Relay.GraphQLPageInfoType),
      resolve: (obj) => obj.pageInfo,
    }),
  ],
});

const mapsConnectionCursor = Relay.createConnectionCursor(
  "MapsConnection",
  z.string(),
);

export const queryFields = [
  t.field({
    name: "maps",
    description: "A connection of all available maps within the library",
    type: t.NonNull(GraphQLMapsConnectionType),
    args: {
      first: t.arg(t.Int, "The amount of items to fetch."),
      after: t.arg(t.String, "Cursor after which items should be fetched."),
      titleNeedle: t.arg(t.String, "Needle for filtering the items."),
    },
    resolve: (_, args, context) => {
      const cursor = mapsConnectionCursor.decode(args.after);
      const first = Relay.decodeFirst(50, 10)(args.first);
      return Relay.buildConnectionObject({
        listData: lib.getPaginatedMaps(context, {
          first: first + 1,
          cursor,
          titleNeedle: args.titleNeedle ?? null,
        }),
        amount: first,
        encodeCursor: (map) =>
          mapsConnectionCursor.encode({ createdAt: 0, id: map.id }),
      });
    },
  }),
  t.field({
    name: "activeMap",
    description: "The active map that is shared with the players.",
    type: GraphQLMapType,
    resolve: (_, __, context) => lib.getActiveMap(context),
  }),
  t.field({
    name: "map",
    description: "Get a map by id.",
    type: GraphQLMapType,
    args: {
      id: t.arg(t.NonNullInput(t.ID)),
    },
    resolve: (_, args, context) => lib.getMapById(context, { mapId: args.id }),
  }),
];

const GraphQLMapPingType = t.objectType<lib.MapPing>({
  name: "MapPing",
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
    }),
    t.field({
      name: "x",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "y",
      type: t.NonNull(t.Float),
    }),
  ],
});

export const subscriptionFields = [
  t.subscriptionField({
    name: "mapPing",
    type: t.NonNull(GraphQLMapPingType),
    args: {
      mapId: t.arg(t.NonNullInput(t.ID)),
    },
    subscribe: (_, args, context) =>
      context.pubSub.subscribe("mapPing", args.mapId),
  }),
];
