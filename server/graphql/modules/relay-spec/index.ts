import { z } from "zod";

export * from "./graphql-page-info-type";

export const API_VERSION = "01" as const;

export const base64Encode = (input: string) =>
  Buffer.from(encodeURIComponent(input)).toString("base64");
export const base64Decode = (input: string) =>
  decodeURIComponent(Buffer.from(input, "base64").toString("utf-8"));

export const encodeId = (resourceIdentifier: string) => (id: string) =>
  base64Encode(`${API_VERSION}:${resourceIdentifier}:${id}`);

/** Returns the `[version, type, id]` parts of a global id, or `null` if it is malformed. */
export const decodeId = (input: string): [string, string, string] | null => {
  const parts = base64Decode(input).split(":");
  return parts.length === 3 ? [parts[0], parts[1], parts[2]] : null;
};

/** Returns the resource id of a global id of the given type, or throws. */
export const decodeTypedId = (resourceIdentifier: string, input: string) => {
  const parts = decodeId(input);
  if (parts === null) {
    throw new Error("Invalid id.");
  }
  if (parts[1] !== resourceIdentifier) {
    throw new Error(`Invalid type '${parts[1]}'.`);
  }
  return parts[2];
};

export const decodeFirst =
  (maximumCount = 50, defaultCount = maximumCount) =>
  (first: number | null | undefined): number => {
    if (first == null) return defaultCount;
    if (first < 0 || first > maximumCount) {
      throw new Error("Invalid first argument.");
    }
    return first;
  };

export const IntegerFromString = z
  .string()
  .regex(/^-?\d+$/)
  .transform(Number);

/**
 * Cursors for connections ordered by creation date and id, encoded as
 * `base64("1:<connection>:<createdAt>:<id>")`.
 */
export const createConnectionCursor = <TId extends string | number>(
  connection: string,
  idSchema: z.ZodType<TId, string>,
) => {
  const CursorModel = z.tuple([
    z.literal("1"),
    z.literal(connection),
    IntegerFromString,
    idSchema,
  ]);

  return {
    encode: (record: { createdAt: number; id: TId }) =>
      base64Encode(["1", connection, record.createdAt, record.id].join(":")),
    decode: (
      cursor: string | null | undefined,
    ): null | { lastCreatedAt: number; lastId: TId } => {
      if (cursor == null || cursor === "") return null;
      const result = CursorModel.safeParse(base64Decode(cursor).split(":"));
      if (!result.success) {
        throw new Error("Invalid cursor.");
      }
      const [, , lastCreatedAt, lastId] = result.data;
      return { lastCreatedAt, lastId };
    },
  };
};

export const buildConnectionObject = <T>(params: {
  listData: T[];
  amount: number;
  encodeCursor: (input: T) => string;
}) => {
  let hasNextPage = false;
  let listData = params.listData;
  if (listData.length > params.amount) {
    listData = listData.slice(0, params.amount);
    hasNextPage = true;
  }

  const edges = listData.map((node) => ({
    cursor: params.encodeCursor(node),
    node,
  }));

  return {
    edges,
    pageInfo: {
      hasNextPage,
      hasPreviousPage: false,
      startCursor: edges[0]?.cursor ?? "",
      endCursor: edges[edges.length - 1]?.cursor ?? "",
    },
  };
};
