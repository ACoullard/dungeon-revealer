import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import * as sql from "../sql";
import type { BuiltDataset } from "./compendium-import";

export type Dependencies = {
  db: DatabaseSync;
};

/** Stored warnings are capped; `warningCount` keeps the full number. */
const MAX_STORED_WARNINGS = 500;

export const DatasetModel = z.object({
  name: z.string(),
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

const selectMonsterSummaries = /* SQL */ `
  SELECT
    "id",
    "dataset",
    "name",
    "source",
    "cr",
    "type",
    "size",
    "token_url" AS "tokenUrl",
    "image_url" AS "imageUrl"
  FROM
    "compendium_monsters"
`;

export const listDatasets = ({ db }: Dependencies) =>
  z.array(DatasetModel).parse(
    db
      .prepare(
        /* SQL */ `
        SELECT
          "name",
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
  for (const table of ["compendium_entities", "compendium_monsters"]) {
    db.prepare(`DELETE FROM "${table}" WHERE "dataset" = ?`).run(name);
  }
};

/**
 * Replaces everything stored for the dataset. Monsters whose id is already
 * owned by another dataset are skipped with a warning.
 */
export const replaceDataset = (
  { db }: Dependencies,
  params: { name: string; dataset: BuiltDataset; importedAt: number },
) =>
  transaction(db, () => {
    deleteDatasetRows(db, params.name);
    const warnings = [...params.dataset.warnings];

    const insertEntity = db.prepare(/* SQL */ `
      INSERT INTO "compendium_entities" ("dataset", "type", "source", "name", "file", "data")
      VALUES ($dataset, $type, $source, $name, $file, $data)
    `);
    for (const entity of params.dataset.entities) {
      insertEntity.run({
        $dataset: params.name,
        $type: entity.type,
        $source: entity.source,
        $name: entity.name,
        $file: entity.file,
        $data: entity.data,
      });
    }

    const findMonsterOwner = db.prepare(
      `SELECT "dataset" FROM "compendium_monsters" WHERE "id" = ?`,
    );
    const insertMonster = db.prepare(/* SQL */ `
      INSERT INTO "compendium_monsters" (
        "id", "dataset", "name", "source", "cr", "cr_value", "type", "size",
        "token_url", "image_url", "data", "fluff", "legendary_group"
      )
      VALUES (
        $id, $dataset, $name, $source, $cr, $crValue, $type, $size,
        $tokenUrl, $imageUrl, $data, $fluff, $legendaryGroup
      )
    `);
    let monsterCount = 0;
    for (const monster of params.dataset.monsters) {
      const owner = findMonsterOwner.get(monster.id);
      if (owner) {
        warnings.push(
          `${monster.name} (${monster.source}) is already imported from "${String(owner.dataset)}"`,
        );
        continue;
      }
      insertMonster.run({
        $id: monster.id,
        $dataset: params.name,
        $name: monster.name,
        $source: monster.source,
        $cr: monster.cr,
        $crValue: monster.crValue,
        $type: monster.type,
        $size: monster.size,
        $tokenUrl: monster.tokenUrl,
        $imageUrl: monster.imageUrl,
        $data: monster.data,
        $fluff: monster.fluff,
        $legendaryGroup: monster.legendaryGroup,
      });
      monsterCount++;
    }

    db.prepare(
      /* SQL */ `
      INSERT OR REPLACE INTO "compendium_datasets" (
        "name", "imported_at", "entity_count", "monster_count", "warning_count", "warnings"
      )
      VALUES ($name, $importedAt, $entityCount, $monsterCount, $warningCount, $warnings)
    `,
    ).run({
      $name: params.name,
      $importedAt: params.importedAt,
      $entityCount: params.dataset.entities.length,
      $monsterCount: monsterCount,
      $warningCount: warnings.length,
      $warnings: JSON.stringify(warnings.slice(0, MAX_STORED_WARNINGS)),
    });
  });

export const removeDataset = ({ db }: Dependencies, name: string) =>
  transaction(db, () => {
    deleteDatasetRows(db, name);
    db.prepare(`DELETE FROM "compendium_datasets" WHERE "name" = ?`).run(name);
  });

export type MonsterFilter = {
  name: string | null;
  crMin: number | null;
  crMax: number | null;
  type: string | null;
  source: string | null;
};

export type GetPaginatedMonstersParameter = {
  first: number;
  filter: MonsterFilter;
  cursor: { lastName: string; lastId: string } | null;
};

export const getPaginatedMonsters = (
  { db }: Dependencies,
  { first, filter, cursor }: GetPaginatedMonstersParameter,
) =>
  z.array(MonsterSummaryModel).parse(
    db
      .prepare(
        /* SQL */ `
        ${selectMonsterSummaries}
        ${sql.whereAnd(
          filter.name ? `"name" LIKE $name` : null,
          filter.crMin !== null ? `"cr_value" >= $crMin` : null,
          filter.crMax !== null ? `"cr_value" <= $crMax` : null,
          filter.type ? `"type" = $type` : null,
          filter.source ? `"source" = $source` : null,
          cursor
            ? `("name" COLLATE NOCASE > $lastName OR ("name" COLLATE NOCASE = $lastName AND "id" > $lastId))`
            : null,
        )}
        ORDER BY
          "name" COLLATE NOCASE,
          "id"
        LIMIT $first
      `,
      )
      .all({
        $first: first,
        ...(filter.name && { $name: `%${filter.name}%` }),
        ...(filter.crMin !== null && { $crMin: filter.crMin }),
        ...(filter.crMax !== null && { $crMax: filter.crMax }),
        ...(filter.type && { $type: filter.type }),
        ...(filter.source && { $source: filter.source }),
        ...(cursor && { $lastName: cursor.lastName, $lastId: cursor.lastId }),
      }),
  );

export const getMonsterById = ({ db }: Dependencies, id: string) =>
  MonsterSummaryModel.nullable().parse(
    db.prepare(`${selectMonsterSummaries} WHERE "id" = ?`).get(id) ?? null,
  );

export const getMonsterDetails = ({ db }: Dependencies, id: string) =>
  MonsterDetailsModel.nullable().parse(
    db
      .prepare(
        /* SQL */ `
        SELECT "data", "fluff", "legendary_group" AS "legendaryGroup"
        FROM "compendium_monsters"
        WHERE "id" = ?
      `,
      )
      .get(id) ?? null,
  );

const distinctValues = (db: DatabaseSync, column: "type" | "source") =>
  z
    .array(z.object({ value: z.string() }))
    .parse(
      db
        .prepare(
          `SELECT DISTINCT "${column}" AS "value" FROM "compendium_monsters" WHERE "${column}" IS NOT NULL AND "${column}" != '' ORDER BY "${column}" COLLATE NOCASE`,
        )
        .all(),
    )
    .map((row) => row.value);

export const getMonsterFilterOptions = ({ db }: Dependencies) => ({
  types: distinctValues(db, "type"),
  sources: distinctValues(db, "source"),
});
