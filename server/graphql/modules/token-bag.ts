import * as lib from "../../token-bag-lib";
import type { MapEntity, MapTokenEntity } from "../../maps";
import { getTokenImageById } from "../../token-image-lib";
import { t, type GraphQLContextType } from "../types-factory";
import * as Relay from "./relay-spec";
import { decodeImageId, GraphQLTokenImageType } from "./token-image";

export const TOKEN_BAG_ITEM_URI = "TokenBagItem" as const;

export const encodeTokenBagItemId = Relay.encodeId(TOKEN_BAG_ITEM_URI);

const decodeTokenBagItemId = (id: string) =>
  Relay.decodeTypedId(TOKEN_BAG_ITEM_URI, id);

const GraphQLTokenBagItemKindEnum = t.enumType<lib.TokenBagItemKind>({
  name: "TokenBagItemKind",
  values: [
    {
      name: "TEMPLATE",
      description: "Placing it creates an independent copy.",
      value: "template",
    },
    {
      name: "UNIQUE",
      description:
        "Placed at most once per map; its identity is shared across all maps.",
      value: "unique",
    },
  ],
});

const GraphQLTokenBagItemPlacementType = t.objectType<{
  map: MapEntity;
  token: MapTokenEntity;
}>({
  name: "TokenBagItemPlacement",
  description: "A map token linked to a Token Bag item.",
  fields: () => [
    t.field({
      name: "mapId",
      type: t.NonNull(t.ID),
      resolve: (source) => source.map.id,
    }),
    t.field({
      name: "mapTitle",
      type: t.NonNull(t.String),
      resolve: (source) => source.map.title,
    }),
    t.field({
      name: "tokenId",
      type: t.NonNull(t.ID),
      resolve: (source) => source.token.id,
    }),
  ],
});

export const GraphQLTokenBagItemType = t.objectType<lib.TokenBagItemModelType>({
  name: "TokenBagItem",
  description: "A token preset in the DM's Token Bag.",
  interfaces: [Relay.GraphQLNodeInterface],
  isTypeOf: lib.isTypeOfTokenBagItem,
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: (source) => encodeTokenBagItemId(source.id),
    }),
    t.field({
      name: "kind",
      type: t.NonNull(GraphQLTokenBagItemKindEnum),
    }),
    t.field({ name: "title", type: t.NonNull(t.String) }),
    t.field({ name: "label", type: t.NonNull(t.String) }),
    t.field({ name: "color", type: t.NonNull(t.String) }),
    t.field({
      name: "sizeInCells",
      description: "The diameter in grid cells of the map it is placed on.",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "tokenImage",
      type: GraphQLTokenImageType,
      resolve: (source, _, context) =>
        source.tokenImageId
          ? getTokenImageById(context, decodeImageId(source.tokenImageId))
          : null,
    }),
    t.field({ name: "notes", type: t.NonNull(t.String) }),
    t.field({
      name: "referenceId",
      description: "The id of the linked note.",
      type: t.ID,
      resolve: (source) => source.noteReferenceId,
    }),
    t.field({
      name: "monsterId",
      description: "Uid of the linked compendium monster.",
      type: t.String,
    }),
    t.field({ name: "isVisibleForPlayers", type: t.NonNull(t.Boolean) }),
    t.field({ name: "isMovableByPlayers", type: t.NonNull(t.Boolean) }),
    t.field({ name: "isLocked", type: t.NonNull(t.Boolean) }),
    t.field({
      name: "numberCopies",
      description: "Whether copies of a template get a running number.",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "placements",
      description:
        "The map tokens linked to a unique item, or the copies of a template.",
      type: t.NonNull(t.List(t.NonNull(GraphQLTokenBagItemPlacementType))),
      resolve: (source, _, context) => lib.getPlacements(context, source.id),
    }),
  ],
});

const GraphQLTokenBagItemPropsInput = t.inputObjectType({
  name: "TokenBagItemPropsInput",
  fields: () => ({
    title: { type: t.NonNullInput(t.String) },
    label: { type: t.NonNullInput(t.String) },
    color: { type: t.NonNullInput(t.String) },
    sizeInCells: { type: t.NonNullInput(t.Float) },
    tokenImageId: { type: t.ID },
    notes: { type: t.NonNullInput(t.String) },
    referenceId: { type: t.ID, description: "The id of the linked note." },
    monsterId: {
      type: t.String,
      description: "Uid of the linked compendium monster.",
    },
    isVisibleForPlayers: { type: t.NonNullInput(t.Boolean) },
    isMovableByPlayers: { type: t.NonNullInput(t.Boolean) },
    isLocked: { type: t.NonNullInput(t.Boolean) },
    numberCopies: { type: t.NonNullInput(t.Boolean) },
  }),
});

const GraphQLMapTokenReferenceInput = t.inputObjectType({
  name: "MapTokenReferenceInput",
  fields: () => ({
    mapId: { type: t.NonNullInput(t.ID) },
    tokenId: { type: t.NonNullInput(t.ID) },
  }),
});

const GraphQLTokenBagItemCreateInput = t.inputObjectType({
  name: "TokenBagItemCreateInput",
  description: "Provide either 'props' or 'fromMapToken'.",
  fields: () => ({
    kind: { type: t.NonNullInput(GraphQLTokenBagItemKindEnum) },
    props: { type: GraphQLTokenBagItemPropsInput },
    fromMapToken: {
      type: GraphQLMapTokenReferenceInput,
      description:
        "Copies the properties of this token. A unique item gets linked to it.",
    },
  }),
});

const GraphQLTokenBagItemUpdateInput = t.inputObjectType({
  name: "TokenBagItemUpdateInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
    props: { type: t.NonNullInput(GraphQLTokenBagItemPropsInput) },
  }),
});

const GraphQLTokenBagItemDeleteInput = t.inputObjectType({
  name: "TokenBagItemDeleteInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
  }),
});

const GraphQLTokenBagItemPlaceInput = t.inputObjectType({
  name: "TokenBagItemPlaceInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.ID) },
    mapId: { type: t.NonNullInput(t.ID) },
    x: { type: t.NonNullInput(t.Float) },
    y: { type: t.NonNullInput(t.Float) },
  }),
});

const GraphQLTokenBagItemResultType = t.objectType<{
  tokenBagItem: lib.TokenBagItemModelType;
}>({
  name: "TokenBagItemResult",
  fields: () => [
    t.field({
      name: "tokenBagItem",
      type: t.NonNull(GraphQLTokenBagItemType),
    }),
  ],
});

const GraphQLTokenBagItemPlaceResultType = t.objectType<{
  mapTokenId: string;
}>({
  name: "TokenBagItemPlaceResult",
  fields: () => [
    t.field({
      name: "mapTokenId",
      description: "The id of the placed map token.",
      type: t.NonNull(t.ID),
    }),
  ],
});

type PropsInput = {
  title: string;
  label: string;
  color: string;
  sizeInCells: number;
  tokenImageId?: string | null;
  notes: string;
  referenceId?: string | null;
  monsterId?: string | null;
  isVisibleForPlayers: boolean;
  isMovableByPlayers: boolean;
  isLocked: boolean;
  numberCopies: boolean;
};

const decodePropsInput = (input: PropsInput): lib.TokenBagItemProps => {
  if (!(input.sizeInCells > 0)) {
    throw new Error("The size must be greater than zero.");
  }
  return {
    title: input.title,
    label: input.label,
    color: input.color,
    sizeInCells: input.sizeInCells,
    tokenImageId: input.tokenImageId ?? null,
    notes: input.notes,
    noteReferenceId: input.referenceId ?? null,
    monsterId: input.monsterId ?? null,
    isVisibleForPlayers: input.isVisibleForPlayers,
    isMovableByPlayers: input.isMovableByPlayers,
    isLocked: input.isLocked,
    numberCopies: input.numberCopies,
  };
};

export const queryFields = [
  t.field({
    name: "tokenBagItems",
    description: "The DM's Token Bag, ordered by title.",
    type: t.NonNull(t.List(t.NonNull(GraphQLTokenBagItemType))),
    args: {
      titleFilter: t.arg(t.String),
    },
    resolve: (_, args, context) =>
      lib.getTokenBagItems(context, { titleFilter: args.titleFilter || null }),
  }),
];

export const mutationFields = [
  t.field({
    name: "tokenBagItemCreate",
    type: t.NonNull(GraphQLTokenBagItemResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenBagItemCreateInput)),
    },
    resolve: async (_, { input }, context) => {
      if (Boolean(input.props) === Boolean(input.fromMapToken)) {
        throw new Error("Provide either 'props' or 'fromMapToken'.");
      }
      const tokenBagItem = await lib.createTokenBagItem(context, {
        kind: input.kind,
        source: input.fromMapToken
          ? { type: "mapToken", ...input.fromMapToken }
          : { type: "props", props: decodePropsInput(input.props!) },
      });
      return { tokenBagItem };
    },
  }),
  t.field({
    name: "tokenBagItemUpdate",
    type: t.NonNull(GraphQLTokenBagItemResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenBagItemUpdateInput)),
    },
    resolve: async (_, { input }, context) => ({
      tokenBagItem: await lib.updateTokenBagItem(context, {
        id: decodeTokenBagItemId(input.id),
        props: decodePropsInput(input.props),
      }),
    }),
  }),
  t.field({
    name: "tokenBagItemDelete",
    description: "Delete an item. Tokens linked to it keep their properties.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenBagItemDeleteInput)),
    },
    resolve: async (_, { input }, context) => {
      await lib.deleteTokenBagItem(context, {
        id: decodeTokenBagItemId(input.id),
      });
      return true;
    },
  }),
  t.field({
    name: "tokenBagItemPlace",
    description:
      "Take an item out of the bag onto a map. A unique item already on the map is moved there.",
    type: t.NonNull(GraphQLTokenBagItemPlaceResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLTokenBagItemPlaceInput)),
    },
    resolve: (_, { input }, context) =>
      lib.placeTokenBagItem(context, {
        ...input,
        id: decodeTokenBagItemId(input.id),
      }),
  }),
  t.field({
    name: "mapTokenUnlink",
    description:
      "Detach a map token from its Token Bag item. It keeps its properties.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLMapTokenReferenceInput)),
    },
    resolve: async (_, { input }, context) => {
      await lib.unlinkMapToken(context, input);
      return true;
    },
  }),
];

export const resolveTokenBagItem = (context: GraphQLContextType, id: string) =>
  lib.getTokenBagItemById(context, id);
