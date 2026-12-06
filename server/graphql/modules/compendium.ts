import { z } from "zod";
import * as lib from "../../compendium/compendium-lib";
import type { MonsterSummaryType } from "../../compendium/compendium-db";
import { t, type GraphQLContextType } from "../types-factory";
import * as Relay from "./relay-spec";
import { GraphQLTokenImageType } from "./token-image";

export const COMPENDIUM_MONSTER_URI = "CompendiumMonster" as const;
const COMPENDIUM_DATASET_URI = "CompendiumDataset" as const;

const GraphQLCompendiumDatasetType = t.objectType<lib.DatasetStatus>({
  name: "CompendiumDataset",
  description:
    "A folder of 5etools-format data in the compendium directory, and its import status.",
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: (source) => Relay.encodeId(COMPENDIUM_DATASET_URI)(source.name),
    }),
    t.field({ name: "name", type: t.NonNull(t.String) }),
    t.field({
      name: "folderExists",
      description: "False once the folder was removed after importing it.",
      type: t.NonNull(t.Boolean),
    }),
    t.field({
      name: "importedAt",
      description: "Milliseconds since epoch; null if never imported.",
      type: t.Float,
      resolve: (source) => source.imported?.importedAt ?? null,
    }),
    t.field({
      name: "entityCount",
      type: t.NonNull(t.Int),
      resolve: (source) => source.imported?.entityCount ?? 0,
    }),
    t.field({
      name: "monsterCount",
      type: t.NonNull(t.Int),
      resolve: (source) => source.imported?.monsterCount ?? 0,
    }),
    t.field({
      name: "warningCount",
      type: t.NonNull(t.Int),
      resolve: (source) => source.imported?.warningCount ?? 0,
    }),
    t.field({
      name: "warnings",
      description: "Problems found during the last import (capped).",
      type: t.NonNull(t.List(t.NonNull(t.String))),
      resolve: (source) => source.imported?.warnings ?? [],
    }),
  ],
});

const loadDetails = (
  context: GraphQLContextType,
  source: MonsterSummaryType,
) => {
  const details = lib.getMonsterDetails(context, source.id);
  if (!details) {
    throw new Error("Monster not found.");
  }
  return details;
};

export const GraphQLCompendiumMonsterType = t.objectType<MonsterSummaryType>({
  name: "CompendiumMonster",
  description: "A resolved 5etools monster stat block.",
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: (source) => Relay.encodeId(COMPENDIUM_MONSTER_URI)(source.id),
    }),
    t.field({
      name: "uid",
      description:
        "The 5etools uid ('name|source', lower case) that tokens link to.",
      type: t.NonNull(t.String),
      resolve: (source) => source.id,
    }),
    t.field({ name: "dataset", type: t.NonNull(t.String) }),
    t.field({ name: "name", type: t.NonNull(t.String) }),
    t.field({ name: "source", type: t.NonNull(t.String) }),
    t.field({ name: "cr", type: t.String }),
    t.field({ name: "type", type: t.String }),
    t.field({ name: "size", type: t.String }),
    t.field({ name: "tokenUrl", type: t.String }),
    t.field({
      name: "imageUrl",
      description: "The first artwork of the monster's fluff.",
      type: t.String,
    }),
    t.field({
      name: "data",
      description: "The resolved 5etools monster as JSON.",
      type: t.NonNull(t.String),
      resolve: (source, _, context) => loadDetails(context, source).data,
    }),
    t.field({
      name: "fluff",
      description: "The resolved 5etools monster fluff as JSON.",
      type: t.String,
      resolve: (source, _, context) => loadDetails(context, source).fluff,
    }),
    t.field({
      name: "legendaryGroup",
      description:
        "The resolved 5etools legendary group (lair actions, regional effects) as JSON.",
      type: t.String,
      resolve: (source, _, context) =>
        loadDetails(context, source).legendaryGroup,
    }),
  ],
});

type MonsterEdgeType = { cursor: string; node: MonsterSummaryType };

const GraphQLCompendiumMonsterEdgeType = t.objectType<MonsterEdgeType>({
  name: "CompendiumMonsterEdge",
  fields: () => [
    t.field({ name: "cursor", type: t.NonNull(t.String) }),
    t.field({ name: "node", type: t.NonNull(GraphQLCompendiumMonsterType) }),
  ],
});

type MonsterConnectionType = ReturnType<
  typeof Relay.buildConnectionObject<MonsterSummaryType>
>;

const GraphQLCompendiumMonsterConnectionType =
  t.objectType<MonsterConnectionType>({
    name: "CompendiumMonsterConnection",
    fields: () => [
      t.field({
        name: "edges",
        type: t.NonNull(t.List(t.NonNull(GraphQLCompendiumMonsterEdgeType))),
      }),
      t.field({ name: "pageInfo", type: t.NonNull(Relay.GraphQLPageInfoType) }),
    ],
  });

const GraphQLCompendiumMonsterFilterOptionsType = t.objectType<{
  types: string[];
  sources: string[];
}>({
  name: "CompendiumMonsterFilterOptions",
  fields: () => [
    t.field({ name: "types", type: t.NonNull(t.List(t.NonNull(t.String))) }),
    t.field({ name: "sources", type: t.NonNull(t.List(t.NonNull(t.String))) }),
  ],
});

const GraphQLCompendiumMonsterFilterInput = t.inputObjectType({
  name: "CompendiumMonsterFilter",
  fields: () => ({
    name: { type: t.String, description: "Substring of the monster name." },
    crMin: { type: t.Float },
    crMax: { type: t.Float },
    type: { type: t.String, description: "Creature type, e.g. 'humanoid'." },
    source: { type: t.String, description: "Source abbreviation, e.g. 'MM'." },
  }),
});

const MonsterCursorModel = z.tuple([z.literal("1"), z.string(), z.string()]);

const monsterCursor = {
  encode: (record: MonsterSummaryType) =>
    Relay.base64Encode(JSON.stringify(["1", record.name, record.id])),
  decode: (cursor: string | null | undefined) => {
    if (cursor == null || cursor === "") return null;
    const result = MonsterCursorModel.safeParse(
      JSON.parse(Relay.base64Decode(cursor)),
    );
    if (!result.success) {
      throw new Error("Invalid cursor.");
    }
    return { lastName: result.data[1], lastId: result.data[2] };
  },
};

export const queryFields = [
  t.field({
    name: "compendiumDatasets",
    type: t.NonNull(t.List(t.NonNull(GraphQLCompendiumDatasetType))),
    resolve: (_, __, context) => lib.listDatasets(context),
  }),
  t.field({
    name: "compendiumMonsters",
    type: t.NonNull(GraphQLCompendiumMonsterConnectionType),
    args: {
      first: t.arg(t.Int),
      after: t.arg(t.String),
      filter: t.arg(GraphQLCompendiumMonsterFilterInput),
    },
    resolve: (_, args, context) => {
      const first = Relay.decodeFirst(100, 50)(args.first);
      return Relay.buildConnectionObject({
        listData: lib.getPaginatedMonsters(context, {
          first: first + 1,
          cursor: monsterCursor.decode(args.after),
          filter: {
            name: args.filter?.name?.trim() || null,
            crMin: args.filter?.crMin ?? null,
            crMax: args.filter?.crMax ?? null,
            type: args.filter?.type || null,
            source: args.filter?.source || null,
          },
        }),
        amount: first,
        encodeCursor: monsterCursor.encode,
      });
    },
  }),
  t.field({
    name: "compendiumMonster",
    type: GraphQLCompendiumMonsterType,
    args: {
      uid: t.arg(t.NonNullInput(t.String)),
    },
    resolve: (_, args, context) => lib.getMonsterById(context, args.uid),
  }),
  t.field({
    name: "compendiumMonsterFilterOptions",
    type: t.NonNull(GraphQLCompendiumMonsterFilterOptionsType),
    resolve: (_, __, context) => lib.getMonsterFilterOptions(context),
  }),
];

const GraphQLCompendiumDatasetInput = t.inputObjectType({
  name: "CompendiumDatasetInput",
  fields: () => ({
    name: {
      type: t.NonNullInput(t.String),
      description: "The folder name inside the compendium directory.",
    },
  }),
});

const GraphQLCompendiumDatasetRemoveResultType = t.objectType<{
  name: string;
  dataset: lib.DatasetStatus | null;
}>({
  name: "CompendiumDatasetRemoveResult",
  fields: () => [
    t.field({
      name: "removedDatasetId",
      type: t.NonNull(t.ID),
      resolve: (source) => Relay.encodeId(COMPENDIUM_DATASET_URI)(source.name),
    }),
    t.field({
      name: "dataset",
      description: "The dataset, if its folder still exists.",
      type: GraphQLCompendiumDatasetType,
    }),
  ],
});

const GraphQLCompendiumMonsterTokenImageCreateInput = t.inputObjectType({
  name: "CompendiumMonsterTokenImageCreateInput",
  fields: () => ({
    monsterUid: { type: t.NonNullInput(t.String) },
  }),
});

export const mutationFields = [
  t.field({
    name: "compendiumDatasetImport",
    description:
      "Imports (or re-imports) a folder of the compendium directory, replacing its previous data.",
    type: t.NonNull(GraphQLCompendiumDatasetType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLCompendiumDatasetInput)),
    },
    resolve: (_, { input }, context) => lib.importDataset(context, input.name),
  }),
  t.field({
    name: "compendiumDatasetRemove",
    description: "Removes the imported data of a dataset; its folder is kept.",
    type: t.NonNull(GraphQLCompendiumDatasetRemoveResultType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLCompendiumDatasetInput)),
    },
    resolve: async (_, { input }, context) => ({
      name: input.name,
      dataset: await lib.removeDataset(context, input.name),
    }),
  }),
  t.field({
    name: "compendiumMonsterTokenImageCreate",
    description:
      "Downloads the monster's token art into the token image library.",
    type: t.NonNull(GraphQLTokenImageType),
    args: {
      input: t.arg(
        t.NonNullInput(GraphQLCompendiumMonsterTokenImageCreateInput),
      ),
    },
    resolve: (_, { input }, context) =>
      lib.createMonsterTokenImage(context, input.monsterUid),
  }),
];
