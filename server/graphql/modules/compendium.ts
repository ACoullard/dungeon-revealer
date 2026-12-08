import { z } from "zod";
import * as lib from "../../compendium/compendium-lib";
import type {
  MonsterSearchCursor,
  MonsterSearchResultType,
  MonsterSummaryType,
} from "../../compendium/compendium-db";
import type { Edition } from "../../compendium/creature";
import type { FolderListing } from "../../compendium/compendium-folder";
import { t, type GraphQLContextType } from "../types-factory";
import * as Relay from "./relay-spec";
import { GraphQLTokenImageType } from "./token-image";

export const COMPENDIUM_MONSTER_URI = "CompendiumMonster" as const;
const COMPENDIUM_SOURCE_URI = "CompendiumSource" as const;

export const GraphQLCompendiumEditionType = t.enumType<Edition>({
  name: "CompendiumEdition",
  description: "A D&D 5e rules edition.",
  values: [
    {
      name: "RULES_2014",
      value: "2014",
      description: "5e as published in 2014.",
    },
    {
      name: "RULES_2024",
      value: "2024",
      description: 'The 2024 revision of 5e ("5.5e").',
    },
  ],
});

const GraphQLCompendiumSourceType = t.objectType<lib.SourceStatus>({
  name: "CompendiumSource",
  description:
    "The server folder of 5etools-format data for a rules edition, and its import status.",
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: (source) =>
        Relay.encodeId(COMPENDIUM_SOURCE_URI)(source.edition),
    }),
    t.field({
      name: "edition",
      type: t.NonNull(GraphQLCompendiumEditionType),
    }),
    t.field({
      name: "path",
      description:
        "Absolute path on the server; null until a folder is chosen.",
      type: t.String,
    }),
    t.field({
      name: "pathExists",
      description: "False once the chosen folder is missing.",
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

const GraphQLCompendiumFolderEntryType = t.objectType<
  FolderListing["folders"][number]
>({
  name: "CompendiumFolderEntry",
  fields: () => [
    t.field({ name: "name", type: t.NonNull(t.String) }),
    t.field({ name: "path", type: t.NonNull(t.String) }),
  ],
});

const GraphQLCompendiumFolderType = t.objectType<FolderListing>({
  name: "CompendiumFolder",
  description: "A folder on the server.",
  fields: () => [
    t.field({ name: "path", type: t.NonNull(t.String) }),
    t.field({
      name: "parent",
      description: "Null for a root folder.",
      type: t.String,
    }),
    t.field({
      name: "folders",
      type: t.NonNull(t.List(t.NonNull(GraphQLCompendiumFolderEntryType))),
    }),
    t.field({
      name: "roots",
      description: "The root folders of the server, e.g. its drives.",
      type: t.NonNull(t.List(t.NonNull(t.String))),
    }),
    t.field({
      name: "error",
      description: "Why the folder cannot be listed, e.g. it does not exist.",
      type: t.String,
    }),
  ],
});

const loadDetails = (
  context: GraphQLContextType,
  source: MonsterSummaryType,
) => {
  const details = lib.getMonsterDetails(context, source);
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
      // Datasets of different editions can import the same uid.
      resolve: (source) =>
        Relay.encodeId(COMPENDIUM_MONSTER_URI)(
          JSON.stringify([source.dataset, source.id]),
        ),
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
    t.field({
      name: "edition",
      description: "The rules edition the stat block is written for.",
      type: t.NonNull(GraphQLCompendiumEditionType),
    }),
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
    name: {
      type: t.String,
      description:
        "Substring of the monster name. Results are ordered by how well the name matches.",
    },
    crMin: { type: t.Float },
    crMax: { type: t.Float },
    type: { type: t.String, description: "Creature type, e.g. 'humanoid'." },
    source: { type: t.String, description: "Source abbreviation, e.g. 'MM'." },
  }),
});

const MonsterCursorModel = z.tuple([
  z.literal("2"),
  z.number(),
  z.string(),
  z.string(),
]);

const monsterCursor = {
  encode: (record: MonsterSearchResultType) =>
    Relay.base64Encode(
      JSON.stringify(["2", record.rank, record.name, record.id]),
    ),
  decode: (cursor: string | null | undefined): MonsterSearchCursor | null => {
    if (cursor == null || cursor === "") return null;
    const result = MonsterCursorModel.safeParse(
      JSON.parse(Relay.base64Decode(cursor)),
    );
    if (!result.success) {
      throw new Error("Invalid cursor.");
    }
    const [, rank, lastName, lastId] = result.data;
    return { rank, lastName, lastId };
  },
};

const editionArgument = t.arg(
  GraphQLCompendiumEditionType,
  "The edition the DM plays. With datasets of both editions imported, only those of this edition are used.",
);

export const queryFields = [
  t.field({
    name: "compendiumSources",
    description: "One source per rules edition.",
    type: t.NonNull(t.List(t.NonNull(GraphQLCompendiumSourceType))),
    resolve: (_, __, context) => lib.listSources(context),
  }),
  t.field({
    name: "compendiumFolder",
    description: "The subfolders of a server folder, for choosing a source.",
    type: t.NonNull(GraphQLCompendiumFolderType),
    args: {
      path: t.arg(t.String, "Absolute path; the server's home folder if null."),
    },
    resolve: (_, args, context) => lib.browseFolder(context, args.path ?? null),
  }),
  t.field({
    name: "compendiumMonsters",
    type: t.NonNull(GraphQLCompendiumMonsterConnectionType),
    args: {
      first: t.arg(t.Int),
      after: t.arg(t.String),
      filter: t.arg(GraphQLCompendiumMonsterFilterInput),
      edition: editionArgument,
    },
    resolve: (_, args, context) => {
      const first = Relay.decodeFirst(100, 50)(args.first);
      return Relay.buildConnectionObject({
        listData: lib.getPaginatedMonsters(context, {
          first: first + 1,
          cursor: monsterCursor.decode(args.after),
          edition: args.edition ?? null,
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
      edition: editionArgument,
    },
    resolve: (_, args, context) =>
      lib.getMonsterById(context, args.uid, args.edition ?? null),
  }),
  t.field({
    name: "compendiumActiveEdition",
    description:
      "The edition compendium queries use when given this edition argument: that edition if imported, else the only imported one. Null if nothing is imported, or both editions are and none was given.",
    type: GraphQLCompendiumEditionType,
    args: { edition: editionArgument },
    resolve: (_, args, context) =>
      lib.getActiveEdition(context, args.edition ?? null),
  }),
  t.field({
    name: "compendiumMonsterFilterOptions",
    type: t.NonNull(GraphQLCompendiumMonsterFilterOptionsType),
    args: { edition: editionArgument },
    resolve: (_, args, context) =>
      lib.getMonsterFilterOptions(context, args.edition ?? null),
  }),
];

const GraphQLCompendiumSourceUpdateInput = t.inputObjectType({
  name: "CompendiumSourceUpdateInput",
  fields: () => ({
    edition: { type: t.NonNullInput(GraphQLCompendiumEditionType) },
    path: {
      type: t.NonNullInput(t.String),
      description: "Absolute path of a folder on the server.",
    },
  }),
});

const GraphQLCompendiumSourceInput = t.inputObjectType({
  name: "CompendiumSourceInput",
  fields: () => ({
    edition: { type: t.NonNullInput(GraphQLCompendiumEditionType) },
  }),
});

const GraphQLCompendiumMonsterTokenImageCreateInput = t.inputObjectType({
  name: "CompendiumMonsterTokenImageCreateInput",
  fields: () => ({
    monsterUid: { type: t.NonNullInput(t.String) },
  }),
});

export const mutationFields = [
  t.field({
    name: "compendiumSourceUpdate",
    description:
      "Chooses the folder of an edition; its data is kept until the next import.",
    type: t.NonNull(GraphQLCompendiumSourceType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLCompendiumSourceUpdateInput)),
    },
    resolve: (_, { input }, context) => lib.updateSourcePath(context, input),
  }),
  t.field({
    name: "compendiumSourceImport",
    description:
      "Imports (or re-imports) the folder of an edition, replacing its previous data.",
    type: t.NonNull(GraphQLCompendiumSourceType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLCompendiumSourceInput)),
    },
    resolve: (_, { input }, context) =>
      lib.importSource(context, input.edition),
  }),
  t.field({
    name: "compendiumSourceRemove",
    description: "Removes the imported data of an edition; its folder is kept.",
    type: t.NonNull(GraphQLCompendiumSourceType),
    args: {
      input: t.arg(t.NonNullInput(GraphQLCompendiumSourceInput)),
    },
    resolve: (_, { input }, context) =>
      lib.removeSourceData(context, input.edition),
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
