import { z } from "zod";
import { Buffer } from "buffer";
import type { Database } from "sqlite";
import * as sql from "./sql";

const getTimestamp = () => new Date().getTime();

export const TokenImageModel = z.object({
  id: z.number(),
  title: z.string(),
  sha256: z.instanceof(Buffer),
  extension: z.string(),
  createdAt: z.number(),
});

export type TokenImageType = z.infer<typeof TokenImageModel>;

export type Dependencies = {
  db: Database;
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

export const getTokenImageBySHA256 = async (
  { db }: Dependencies,
  sha256: string,
) =>
  TokenImageModel.nullable().parse(
    (await db.get(`${selectTokenImages} WHERE "sha256" = $sha256`, {
      $sha256: Buffer.from(sha256, "hex"),
    })) ?? null,
  );

export const getTokenById = async ({ db }: Dependencies, id: number) =>
  TokenImageModel.parse(
    await db.get(`${selectTokenImages} WHERE "id" = $id`, { $id: id }),
  );

export const createTokenImage = async (
  { db }: Dependencies,
  params: {
    title: string;
    sha256: string;
    sourceSha256: string | null;
    fileExtension: string;
  },
) => {
  const result = await db.run(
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
    {
      $title: params.title,
      $sha256: Buffer.from(params.sha256, "hex"),
      $sourceSha256:
        params.sourceSha256 === null
          ? null
          : Buffer.from(params.sourceSha256, "hex"),
      $extension: params.fileExtension,
      $createdAt: getTimestamp(),
    },
  );
  return z.number().parse(result.lastID);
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

export const getPaginatedTokenImages = async (
  { db }: Dependencies,
  params: GetPaginatedTokenImagesParameter,
) =>
  z.array(TokenImageModel).parse(
    await db.all(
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
      {
        $first: params.first,
        $sourceSha256: params.sourceSha256
          ? Buffer.from(params.sourceSha256, "hex")
          : undefined,
        $titleFilter: params.titleFilter
          ? `%${params.titleFilter}%`
          : undefined,
        $lastCreatedAt: params.cursor?.lastCreatedAt,
        $lastId: params.cursor?.lastId,
      },
    ),
  );
