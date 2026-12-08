import { z } from "zod";
import { randomUUID } from "crypto";
import type { DatabaseSync } from "node:sqlite";
import * as sql from "./sql";

export const TokenBagItemKindModel = z.enum(["template", "unique"]);

export type TokenBagItemKind = z.infer<typeof TokenBagItemKindModel>;

export type TokenBagItemProps = {
  title: string;
  label: string;
  color: string;
  sizeInCells: number;
  tokenImageId: string | null;
  notes: string;
  noteReferenceId: string | null;
  /** Uid of the linked compendium monster. */
  monsterId: string | null;
  isVisibleForPlayers: boolean;
  isMovableByPlayers: boolean;
  isLocked: boolean;
  numberCopies: boolean;
};

export type TokenBagItemModelType = TokenBagItemProps & {
  id: string;
  kind: TokenBagItemKind;
  createdAt: number;
  updatedAt: number;
};

const TokenBagItemRow = z
  .object({
    id: z.string(),
    kind: TokenBagItemKindModel,
    title: z.string(),
    label: z.string(),
    color: z.string(),
    size_in_cells: z.number(),
    token_image_id: z.string().nullable(),
    notes: z.string(),
    note_reference_id: z.string().nullable(),
    monster_id: z.string().nullable(),
    is_visible_for_players: z.number(),
    is_movable_by_players: z.number(),
    is_locked: z.number(),
    number_copies: z.number(),
    created_at: z.number(),
    updated_at: z.number(),
  })
  .transform((row): TokenBagItemModelType => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    label: row.label,
    color: row.color,
    sizeInCells: row.size_in_cells,
    tokenImageId: row.token_image_id,
    notes: row.notes,
    noteReferenceId: row.note_reference_id,
    monsterId: row.monster_id,
    isVisibleForPlayers: row.is_visible_for_players === 1,
    isMovableByPlayers: row.is_movable_by_players === 1,
    isLocked: row.is_locked === 1,
    numberCopies: row.number_copies === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

type Dependencies = {
  db: DatabaseSync;
};

const getTimestamp = () => new Date().getTime();

const selectTokenBagItems = /* SQL */ `
  SELECT
    "id",
    "kind",
    "title",
    "label",
    "color",
    "size_in_cells",
    "token_image_id",
    "notes",
    "note_reference_id",
    "monster_id",
    "is_visible_for_players",
    "is_movable_by_players",
    "is_locked",
    "number_copies",
    "created_at",
    "updated_at"
  FROM
    "token_bag_items"
`;

export const getTokenBagItemById = ({ db }: Dependencies, id: string) =>
  TokenBagItemRow.nullable().parse(
    db.prepare(`${selectTokenBagItems} WHERE "id" = ?`).get(id) ?? null,
  );

export const createTokenBagItem = (
  { db }: Dependencies,
  params: { kind: TokenBagItemKind; props: TokenBagItemProps },
) => {
  const id = randomUUID();
  const timestamp = getTimestamp();
  db.prepare(
    /* SQL */ `
    INSERT INTO "token_bag_items" (
      "id",
      "kind",
      "title",
      "label",
      "color",
      "size_in_cells",
      "token_image_id",
      "notes",
      "note_reference_id",
      "monster_id",
      "is_visible_for_players",
      "is_movable_by_players",
      "is_locked",
      "number_copies",
      "created_at",
      "updated_at"
    )
    VALUES (
      $id,
      $kind,
      $title,
      $label,
      $color,
      $sizeInCells,
      $tokenImageId,
      $notes,
      $noteReferenceId,
      $monsterId,
      $isVisibleForPlayers,
      $isMovableByPlayers,
      $isLocked,
      $numberCopies,
      $createdAt,
      $updatedAt
    )
  `,
  ).run({
    $id: id,
    $kind: params.kind,
    ...toRowParameters(params.props),
    $createdAt: timestamp,
    $updatedAt: timestamp,
  });
  return id;
};

export const updateTokenBagItem = (
  { db }: Dependencies,
  params: { id: string; props: TokenBagItemProps },
) => {
  db.prepare(
    /* SQL */ `
    UPDATE "token_bag_items"
    SET
      "title" = $title,
      "label" = $label,
      "color" = $color,
      "size_in_cells" = $sizeInCells,
      "token_image_id" = $tokenImageId,
      "notes" = $notes,
      "note_reference_id" = $noteReferenceId,
      "monster_id" = $monsterId,
      "is_visible_for_players" = $isVisibleForPlayers,
      "is_movable_by_players" = $isMovableByPlayers,
      "is_locked" = $isLocked,
      "number_copies" = $numberCopies,
      "updated_at" = $updatedAt
    WHERE
      "id" = $id
  `,
  ).run({
    $id: params.id,
    ...toRowParameters(params.props),
    $updatedAt: getTimestamp(),
  });
};

export const deleteTokenBagItem = ({ db }: Dependencies, id: string) => {
  db.prepare(/* SQL */ `DELETE FROM "token_bag_items" WHERE "id" = ?`).run(id);
};

export const getTokenBagItems = (
  { db }: Dependencies,
  params: { titleFilter: string | null },
) =>
  z.array(TokenBagItemRow).parse(
    db
      .prepare(
        /* SQL */ `
        ${selectTokenBagItems}
        ${sql.whereAnd(params.titleFilter ? `"title" LIKE $titleFilter` : null)}
        ORDER BY
          "title" COLLATE NOCASE ASC,
          "id" ASC
      `,
      )
      .all({
        ...(params.titleFilter && {
          $titleFilter: `%${params.titleFilter}%`,
        }),
      }),
  );

const toRowParameters = (props: TokenBagItemProps) => ({
  $title: props.title,
  $label: props.label,
  $color: props.color,
  $sizeInCells: props.sizeInCells,
  $tokenImageId: props.tokenImageId,
  $notes: props.notes,
  $noteReferenceId: props.noteReferenceId,
  $monsterId: props.monsterId,
  $isVisibleForPlayers: props.isVisibleForPlayers ? 1 : 0,
  $isMovableByPlayers: props.isMovableByPlayers ? 1 : 0,
  $isLocked: props.isLocked ? 1 : 0,
  $numberCopies: props.numberCopies ? 1 : 0,
});
