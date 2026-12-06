export type EntryRecord = Record<string, unknown>;

export const isRecord = (value: unknown): value is EntryRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
