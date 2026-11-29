import camelCase from "lodash/camelCase";
import * as md from "./markdown-to-plain-text";

export type NoteImportData = {
  id: string;
  title: string;
  isEntryPoint: boolean;
  content: string;
  sanitizedContent: string;
};

const split1 = (input: string, delimiter: string): [string, string] | null => {
  const index = input.indexOf(delimiter);
  if (index === -1) {
    return null;
  }
  return [input.substring(0, index), input.substring(index + delimiter.length)];
};

const parseMetaHead = (input: string) => {
  const match = input.match(/^---\n([^]*)\n---/);
  if (!match) {
    throw new Error("Could not parse meta-data.");
  }
  return match[1];
};

/** Reads the `key: value` lines of the meta-data head; keys are camel-cased. */
const parseMetaDataRecords = (input: string) => {
  const records = new Map<string, string>();
  for (const line of input.split("\n")) {
    const pair = split1(line.trim(), ":");
    if (pair) {
      const key = camelCase(pair[0].trim());
      if (!records.has(key)) {
        records.set(key, pair[1].trim());
      }
    }
  }
  return records;
};

const parseBoolean = (value: string) => {
  switch (value.toLowerCase()) {
    case "true":
      return true;
    case "false":
      return false;
    default:
      throw new Error("Failed parsing isEntryPoint.");
  }
};

const decodeMetaData = (records: Map<string, string>) => {
  const id = records.get("id");
  if (id === undefined) {
    throw new Error("Missing id.");
  }
  if (!/^[-\w]+$/.test(id)) {
    throw new Error("Invalid characters in id.");
  }
  const title = records.get("title");
  if (title === undefined) {
    throw new Error("Missing title.");
  }
  const isEntryPoint = records.get("isEntryPoint");
  if (isEntryPoint === undefined) {
    throw new Error("Missing isEntryPoint.");
  }
  return { id, title, isEntryPoint: parseBoolean(isEntryPoint) };
};

const parseBody = (content: string) => {
  const parts = split1(content.replace("---", ""), "---");
  if (parts === null) {
    throw new Error("Could not find body.");
  }
  return parts[1].replace(/^\n*/, "");
};

/** Parses a markdown note with a `---` delimited meta-data head; throws on invalid input. */
export const parseNoteData = (input: string): NoteImportData => {
  const content = input.replace(/\r\n/g, `\n`);
  const metaData = decodeMetaData(parseMetaDataRecords(parseMetaHead(content)));
  const body = parseBody(content);
  return {
    ...metaData,
    content: body,
    sanitizedContent: md.markdownToPlainText(body),
  };
};
