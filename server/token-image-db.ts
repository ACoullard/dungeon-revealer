import { z } from "zod";
import { Buffer } from "buffer";
import type { DatabaseSync } from "node:sqlite";
import * as sql from "./sql";

const getTimestamp = () => new Date().getTime();

export const TokenImageModel = z.object({
  id: z.number(),
  title: z.string(),
  sha256: z.instanceof(Uint8Array).transform((value) => Buffer.from(value)),
  extension: z.string(),
  createdAt: z.number(),
});

export type TokenImageType = z.infer<typeof TokenImageModel>;

export type Dependencies = {
  db: DatabaseSync;
};

const selectTokenImages = /* SQL */ `
  SELECT
    "id",
    "title",
    "sha256",
    "extension",
    "createdAt"
  FROM
    "tokenImages"
`;

export const getTokenImageBySHA256 = ({ db }: Dependencies, sha256: string) =>
  TokenImageModel.nullable().parse(
    db
      .prepare(`${selectTokenImages} WHERE "sha256" = ?`)
      .get(Buffer.from(sha256, "hex")) ?? null,
  );

export const getTokenById = ({ db }: Dependencies, id: number) =>
  TokenImageModel.parse(
    db.prepare(`${selectTokenImages} WHERE "id" = ?`).get(id),
  );

export const createTokenImage = (
  { db }: Dependencies,
  params: {
    title: string;
    sha256: string;
    sourceSha256: string | null;
    fileExtension: string;
  },
) => {
  const result = db
    .prepare(
      /* SQL */ `
      INSERT INTO "tokenImages" (
        "title",
        "sha256",
        "sourceSha256",
        "extension",
        "createdAt"
      )
      VALUES
      (
        $title,
        $sha256,
        $sourceSha256,
        $extension,
        $createdAt
      )
    `,
    )
    .run({
      $title: params.title,
      $sha256: Buffer.from(params.sha256, "hex"),
      $sourceSha256:
        params.sourceSha256 === null
          ? null
          : Buffer.from(params.sourceSha256, "hex"),
      $extension: params.fileExtension,
      $createdAt: getTimestamp(),
    });
  return Number(result.lastInsertRowid);
};

export type GetPaginatedTokenImagesParameter = {
  first: number;
  sourceSha256: string | null;
  titleFilter: string | null;
  cursor: {
    lastCreatedAt: number;
    lastId: number;
  } | null;
};

export const getPaginatedTokenImages = (
  { db }: Dependencies,
  params: GetPaginatedTokenImagesParameter,
) =>
  z.array(TokenImageModel).parse(
    db
      .prepare(
        /* SQL */ `
        ${selectTokenImages}
        ${sql.whereAnd(
          params.sourceSha256 ? `"sourceSha256" = $sourceSha256` : null,
          params.titleFilter ? `"title" LIKE $titleFilter` : null,
          params.cursor
            ? `("createdAt" < $lastCreatedAt OR ("createdAt" = $lastCreatedAt AND "id" < $lastId))`
            : null,
        )}
        ORDER BY
          "createdAt" DESC,
          "id" DESC
        LIMIT $first
      `,
      )
      .all({
        $first: params.first,
        ...(params.sourceSha256 && {
          $sourceSha256: Buffer.from(params.sourceSha256, "hex"),
        }),
        ...(params.titleFilter && {
          $titleFilter: `%${params.titleFilter}%`,
        }),
        ...(params.cursor && {
          $lastCreatedAt: params.cursor.lastCreatedAt,
          $lastId: params.cursor.lastId,
        }),
      }),
  );
