import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import * as sql from "../sql";
import type { BuiltDataset } from "./compendium-import";
import { EDITIONS, type Edition } from "./creature";

export type Dependencies = {
  db: DatabaseSync;
};

/** Stored warnings are capped; `warningCount` keeps the full number. */
const MAX_STORED_WARNINGS = 500;

const EditionModel = z.enum(EDITIONS);

export const DatasetModel = z.object({
  name: z.string(),
  edition: EditionModel,
  importedAt: z.number(),
  entityCount: z.number(),
  monsterCount: z.number(),
  warningCount: z.number(),
  warnings: z
    .string()
    .transform((value) => z.array(z.string()).parse(JSON.parse(value))),
});

export type DatasetType = z.infer<typeof DatasetModel>;

export const MonsterSummaryModel = z.object({
  id: z.string(),
  dataset: z.string(),
  name: z.string(),
  source: z.string(),
  edition: EditionModel,
  cr: z.string().nullable(),
  type: z.string().nullable(),
  size: z.string().nullable(),
  tokenUrl: z.string().nullable(),
  imageUrl: z.string().nullable(),
});

export type MonsterSummaryType = z.infer<typeof MonsterSummaryModel>;

export const MonsterDetailsModel = z.object({
  data: z.string(),
  fluff: z.string().nullable(),
  legendaryGroup: z.string().nullable(),
});

export type MonsterDetailsType = z.infer<typeof MonsterDetailsModel>;

const monsterSummaryColumns = /* SQL */ `
    "m"."id",
    "m"."dataset",
    "m"."name",
    "m"."source",
    "m"."edition",
    "m"."cr",
    "m"."type",
    "m"."size",
    "m"."token_url" AS "tokenUrl",
    "m"."image_url" AS "imageUrl"
`;

const selectMonsterSummaries = /* SQL */ `
  SELECT ${monsterSummaryColumns}
  FROM "compendium_monsters" AS "m"
`;

export const listDatasets = ({ db }: Dependencies) =>
  z.array(DatasetModel).parse(
    db
      .prepare(
        /* SQL */ `
        SELECT
          "name",
          "edition",
          "imported_at" AS "importedAt",
          "entity_count" AS "entityCount",
          "monster_count" AS "monsterCount",
          "warning_count" AS "warningCount",
          "warnings"
        FROM
          "compendium_datasets"
        ORDER BY
          "name"
      `,
      )
      .all(),
  );

const transaction = <T>(db: DatabaseSync, run: () => T): T => {
  db.exec("BEGIN");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
};

const deleteDatasetRows = (db: DatabaseSync, name: string) => {
  for (const table of [
    "compendium_entities",
    "compendium_monsters",
    "compendium_monster_details",
  ]) {
    db.prepare(`DELETE FROM "${table}" WHERE "dataset" = ?`).run(name);
  }
};

/** Replaces everything stored for the dataset of the edition. */
export const replaceDataset = (
  { db }: Dependencies,
  params: { edition: Edition; dataset: BuiltDataset; importedAt: number },
) =>
  transaction(db, () => {
    const name = params.edition;
    deleteDatasetRows(db, name);
    const { warnings } = params.dataset;

    const insertEntity = db.prepare(/* SQL */ `
      INSERT INTO "compendium_entities" ("dataset", "type", "source", "name", "file", "data")
      VALUES ($dataset, $type, $source, $name, $file, $data)
    `);
    for (const entity of params.dataset.entities) {
      insertEntity.run({
        $dataset: name,
        $type: entity.type,
        $source: entity.source,
        $name: entity.name,
        $file: entity.file,
        $data: entity.data,
      });
    }

    const insertMonster = db.prepare(/* SQL */ `
      INSERT INTO "compendium_monsters" (
        "dataset", "id", "name", "source", "edition", "is_reprinted", "cr",
        "cr_value", "type", "size", "token_url", "image_url"
      )
      VALUES (
        $dataset, $id, $name, $source, $edition, $isReprinted, $cr,
        $crValue, $type, $size, $tokenUrl, $imageUrl
      )
    `);
    const insertMonsterDetails = db.prepare(/* SQL */ `
      INSERT INTO "compendium_monster_details" (
        "dataset", "id", "data", "fluff", "legendary_group"
      )
      VALUES ($dataset, $id, $data, $fluff, $legendaryGroup)
    `);
    for (const monster of params.dataset.monsters) {
      insertMonster.run({
        $id: monster.id,
        $dataset: name,
        $name: monster.name,
        $source: monster.source,
        $edition: monster.edition,
        $isReprinted: monster.isReprinted ? 1 : 0,
        $cr: monster.cr,
        $crValue: monster.crValue,
        $type: monster.type,
        $size: monster.size,
        $tokenUrl: monster.tokenUrl,
        $imageUrl: monster.imageUrl,
      });
      insertMonsterDetails.run({
        $dataset: name,
        $id: monster.id,
        $data: monster.data,
        $fluff: monster.fluff,
        $legendaryGroup: monster.legendaryGroup,
      });
    }

    db.prepare(
      /* SQL */ `
      INSERT OR REPLACE INTO "compendium_datasets" (
        "name", "edition", "imported_at", "entity_count", "monster_count",
        "warning_count", "warnings"
      )
      VALUES (
        $name, $edition, $importedAt, $entityCount, $monsterCount,
        $warningCount, $warnings
      )
    `,
    ).run({
      $name: name,
      $edition: params.edition,
      $importedAt: params.importedAt,
      $entityCount: params.dataset.entities.length,
      $monsterCount: params.dataset.monsters.length,
      $warningCount: warnings.length,
      $warnings: JSON.stringify(warnings.slice(0, MAX_STORED_WARNINGS)),
    });
  });

export const removeDataset = ({ db }: Dependencies, edition: Edition) =>
  transaction(db, () => {
    deleteDatasetRows(db, edition);
    db.prepare(`DELETE FROM "compendium_datasets" WHERE "name" = ?`).run(
      edition,
    );
  });

export const getSourcePaths = ({ db }: Dependencies) =>
  new Map(
    z
      .array(z.object({ edition: EditionModel, path: z.string() }))
      .parse(
        db.prepare(`SELECT "edition", "path" FROM "compendium_sources"`).all(),
      )
      .map((row) => [row.edition, row.path]),
  );

export const setSourcePath = (
  { db }: Dependencies,
  params: { edition: Edition; path: string },
) =>
  db
    .prepare(
      /* SQL */ `
      INSERT INTO "compendium_sources" ("edition", "path")
      VALUES ($edition, $path)
      ON CONFLICT ("edition") DO UPDATE SET "path" = "excluded"."path"
    `,
    )
    .run({ $edition: params.edition, $path: params.path });

/**
 * The monsters a request for an edition sees. With datasets of both editions
 * imported, only those of the requested edition are searched; with one edition
 * imported, the request is ignored. 2024 searches leave out monsters that were
 * reprinted in the same dataset, as 5etools hides legacy content.
 */
export type EditionScope = {
  edition: Edition | null;
  isRestricted: boolean;
};

export const getEditionScope = (
  { db }: Dependencies,
  requested: Edition | null,
): EditionScope => {
  const editions = new Set(
    z
      .array(z.object({ edition: EditionModel }))
      .parse(
        db
          .prepare(`SELECT DISTINCT "edition" FROM "compendium_datasets"`)
          .all(),
      )
      .map((row) => row.edition),
  );
  const edition =
    requested !== null && editions.has(requested)
      ? requested
      : editions.size === 1
        ? [...editions][0]
        : null;
  return { edition, isRestricted: edition !== null && editions.size > 1 };
};

const scopeConditions = (scope: EditionScope) => [
  scope.isRestricted
    ? `"m"."dataset" IN (SELECT "name" FROM "compendium_datasets" WHERE "edition" = $edition)`
    : null,
  scope.edition === "2024" ? `"m"."is_reprinted" = 0` : null,
];

const scopeParameters = (scope: EditionScope): Record<string, string> =>
  scope.isRestricted && scope.edition ? { $edition: scope.edition } : {};

export type MonsterFilter = {
  name: string | null;
  crMin: number | null;
  crMax: number | null;
  type: string | null;
  source: string | null;
};

export const MonsterSearchResultModel = MonsterSummaryModel.extend({
  rank: z.number(),
});

export type MonsterSearchResultType = z.infer<typeof MonsterSearchResultModel>;

export type MonsterSearchCursor = {
  rank: number;
  lastName: string;
  lastId: string;
};

export type GetPaginatedMonstersParameter = {
  first: number;
  filter: MonsterFilter;
  scope: EditionScope;
  cursor: MonsterSearchCursor | null;
};

/** The lowercased name, punctuation as spaces and padded, so ' word ' matches whole words. */
const paddedName = [..."(),-/"].reduce(
  (expression, character) => `replace(${expression}, '${character}', ' ')`,
  `' ' || lower("m"."name") || ' '`,
);

/**
 * How well a name matches the search, best first: the whole name, a first
 * whole word, a later whole word, the start of the first word, the start of a
 * later word, anywhere. Within a rank shorter names come first, as the search
 * makes up more of them.
 */
const nameMatchRank = /* SQL */ `
  CASE
    WHEN lower("m"."name") = $name THEN 0
    WHEN instr(${paddedName}, ' ' || $name || ' ') = 1 THEN 1
    WHEN instr(${paddedName}, ' ' || $name || ' ') > 1 THEN 2
    WHEN instr(${paddedName}, ' ' || $name) = 1 THEN 3
    WHEN instr(${paddedName}, ' ' || $name) > 1 THEN 4
    ELSE 5
  END
`;

export const getPaginatedMonsters = (
  { db }: Dependencies,
  { first, filter, scope, cursor }: GetPaginatedMonstersParameter,
) => {
  const isSearch = filter.name !== null;
  return z.array(MonsterSearchResultModel).parse(
    db
      .prepare(
        /* SQL */ `
        SELECT * FROM (
          SELECT
            ${monsterSummaryColumns},
            ${isSearch ? nameMatchRank : "0"} AS "rank",
            ${isSearch ? `length("m"."name")` : "0"} AS "nameLength"
          FROM "compendium_monsters" AS "m"
          ${sql.whereAnd(
            ...scopeConditions(scope),
            isSearch ? `instr(lower("m"."name"), $name) > 0` : null,
            filter.crMin !== null ? `"m"."cr_value" >= $crMin` : null,
            filter.crMax !== null ? `"m"."cr_value" <= $crMax` : null,
            filter.type ? `"m"."type" = $type` : null,
            filter.source ? `"m"."source" = $source` : null,
          )}
        )
        ${sql.whereAnd(
          cursor
            ? `("rank", "nameLength", "name" COLLATE NOCASE, "id") > ($rank, ${isSearch ? "length($lastName)" : "0"}, $lastName, $lastId)`
            : null,
        )}
        ORDER BY
          "rank",
          "nameLength",
          "name" COLLATE NOCASE,
          "id"
        LIMIT $first
      `,
      )
      .all({
        $first: first,
        ...scopeParameters(scope),
        ...(filter.name && { $name: filter.name.toLowerCase() }),
        ...(filter.crMin !== null && { $crMin: filter.crMin }),
        ...(filter.crMax !== null && { $crMax: filter.crMax }),
        ...(filter.type && { $type: filter.type }),
        ...(filter.source && { $source: filter.source }),
        ...(cursor && {
          $rank: cursor.rank,
          $lastName: cursor.lastName,
          $lastId: cursor.lastId,
        }),
      }),
  );
};

/**
 * A monster by uid. The same uid can be imported by datasets of both editions;
 * the one of the scope's edition wins.
 */
export const getMonsterById = (
  { db }: Dependencies,
  id: string,
  scope: EditionScope,
) =>
  MonsterSummaryModel.nullable().parse(
    db
      .prepare(
        /* SQL */ `
        ${selectMonsterSummaries}
        JOIN "compendium_datasets" AS "d" ON "d"."name" = "m"."dataset"
        WHERE "m"."id" = $id
        ORDER BY
          ${scope.edition ? `"d"."edition" = $edition DESC,` : ""}
          "m"."dataset"
        LIMIT 1
      `,
      )
      .get({ $id: id, ...(scope.edition && { $edition: scope.edition }) }) ??
      null,
  );

export const getMonsterDetails = (
  { db }: Dependencies,
  monster: { dataset: string; id: string },
) =>
  MonsterDetailsModel.nullable().parse(
    db
      .prepare(
        /* SQL */ `
        SELECT "data", "fluff", "legendary_group" AS "legendaryGroup"
        FROM "compendium_monster_details"
        WHERE "dataset" = $dataset AND "id" = $id
      `,
      )
      .get({ $dataset: monster.dataset, $id: monster.id }) ?? null,
  );

const distinctValues = (
  db: DatabaseSync,
  column: "type" | "source",
  scope: EditionScope,
) =>
  z
    .array(z.object({ value: z.string() }))
    .parse(
      db
        .prepare(
          /* SQL */ `
          SELECT DISTINCT "m"."${column}" AS "value"
          FROM "compendium_monsters" AS "m"
          ${sql.whereAnd(
            ...scopeConditions(scope),
            `"m"."${column}" IS NOT NULL`,
            `"m"."${column}" != ''`,
          )}
          ORDER BY "value" COLLATE NOCASE
        `,
        )
        .all(scopeParameters(scope)),
    )
    .map((row) => row.value);

export const getMonsterFilterOptions = (
  { db }: Dependencies,
  scope: EditionScope,
) => ({
  types: distinctValues(db, "type", scope),
  sources: distinctValues(db, "source", scope),
});
