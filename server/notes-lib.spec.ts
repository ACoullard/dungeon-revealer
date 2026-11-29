import { describe, expect, it, test } from "vitest";
import type { PubSub } from "@graphql-yoga/subscription";
import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";
import * as lib from "./notes-lib";
import { initialize } from "./database";

const createPubSub = (...events: Array<lib.NotesUpdatesPayload>) => {
  return {
    publish: () => {},
    subscribe: () => {
      const iterator = {
        next: () => {
          if (events.length) {
            return Promise.resolve({ done: false, value: events.pop()! });
          }
          return Promise.resolve({ done: true, value: undefined });
        },
        [Symbol.asyncIterator]: () => iterator,
      };

      return iterator;
    },
  } as any as PubSub<lib.NotesPubSubConfig>;
};

const createSession = (
  role: "unauthenticated" | "admin" | "user" = "unauthenticated",
) => ({
  id: "1",
  role,
});

const getAllValues = async <T>(
  asyncIterable: AsyncIterableIterator<T>,
): Promise<Array<T>> => {
  const values: Array<T> = [];
  for await (const value of asyncIterable) {
    values.push(value);
  }
  return values;
};
test.each([
  [{ lastCreatedAt: 1, lastId: "a" }, { lastCreatedAt: 1, lastId: "a" }, false],
  [{ lastCreatedAt: 1, lastId: "a" }, { lastCreatedAt: 2, lastId: "a" }, true],
  [{ lastCreatedAt: 2, lastId: "a" }, { lastCreatedAt: 1, lastId: "a" }, false],
  [{ lastCreatedAt: 1, lastId: "b" }, { lastCreatedAt: 1, lastId: "a" }, true],
])("isAfterCursor(%o, %o) = %s", (a, b, expectedValue) => {
  expect(lib.isAfterCursor(a, b)).toEqual(expectedValue);
});

const createNoopCursor = () => ({ lastId: "a", lastCreatedAt: 0 });

describe("subscribeToNotesUpdates", () => {
  test("cannot setup if unauthenticated", () => {
    expect(() =>
      lib.subscribeToNotesUpdates(
        {
          session: createSession(),
          pubSub: createPubSub(),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      ),
    ).toThrowErrorMatchingInlineSnapshot(`[Error: Unauthenticated access.]`);
  });

  it("can setup if viewer has role 'user'", () => {
    expect(() =>
      lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub(),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      ),
    ).not.toThrow();
  });

  it("can setup if viewer has role 'admin'", () => {
    expect(() =>
      lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub(),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      ),
    ).not.toThrow();
  });

  describe("NOTE_CHANGE_ACCESS event without entry point filter", () => {
    it("publishes correct event for 'user' role in case the access is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "all",
          removedNoteId: "1",
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes correct event for 'user' role in case the access is changed to 'public'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: "1",
          mode: "all",
          removedNoteId: null,
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes no event for 'admin' role in case the access is changed to 'public'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role when access is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
  });

  describe("NOTE_CHANGE_ACCESS event with entry point filter", () => {
    it("publishes no event for 'user' role when note is no entry point and the role is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes correct event for 'user' role when note is entry point and access is changed to 'public'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: "1",
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes no event for 'user' role when note is no entry point and access is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes correct event for 'user' role when note is entry point and access is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: "1",
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes no event for 'admin' role when note is entry pomt and access is changed to 'admin'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role when note is entry pomt and access is changed to 'public'", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ACCESS",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );

      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
  });

  describe("NOTE_CHANGE_ENTRY_POINT event without entry point filter", () => {
    it("publishes no event for 'user' role for public note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role for public note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role for admin note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role for admin note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role for public note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role for public note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role for admin note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role for admin note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
  });
  describe("NOTE_CHANGE_ENTRY_POINT event with entry point filter", () => {
    it("publishes event for 'user' role for public note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: "1",
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes event for 'user' role for public note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: "1",
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes no event for 'user' role for admin note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role for admin note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes event for 'admin' role for public note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: "1",
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes event for 'admin' role for public note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: "1",
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes event for 'admin' role for admin note when entry point is removed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: "1",
          updatedNoteId: null,
        },
      ]);
    });
    it("publishes event for 'admin' role for admin note when entry point is added", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_ENTRY_POINT",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: "1",
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: null,
        },
      ]);
    });
  });
  describe("NOTE_CHANGE_TITLE event without entry point filter", () => {
    it("publishes event for 'user' role in case public note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "all",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
    it("publishes no event for 'user' role in case admin note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes event for 'admin' role in case public note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "all",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
    it("publishes event for 'admin' role in case admin note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "all",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "all",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
  });
  describe("NOTE_CHANGE_TITLE event with entry point filter", () => {
    it("publishes event for 'user' role in case public entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
    it("publishes no event for 'user' role in case admin entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role in case public non entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'user' role in case admin non entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("user"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes no event for 'admin' role in case public non entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });

    it("publishes event for 'admin' role in case admin entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
    it("publishes no event for 'admin' role in case admin non entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "admin",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: false,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([]);
    });
    it("publishes event for 'admin' role in case public entry point note title is changed", async () => {
      const result = await lib.subscribeToNotesUpdates(
        {
          session: createSession("admin"),
          pubSub: createPubSub({
            type: "NOTE_CHANGE_TITLE",
            access: "public",
            noteId: "1",
            createdAt: 1,
            isEntryPoint: true,
          }),
        },
        {
          mode: "entrypoint",
          cursor: createNoopCursor(),
          hasNextPage: false,
        },
      );
      const values = await getAllValues(result);
      expect(values).toEqual([
        {
          addedNodeId: null,
          mode: "entrypoint",
          removedNoteId: null,
          updatedNoteId: "1",
        },
      ]);
    });
  });
  it("publishes no event for out of range cursor", async () => {
    const result = await lib.subscribeToNotesUpdates(
      {
        session: createSession("admin"),
        pubSub: createPubSub({
          type: "NOTE_CHANGE_TITLE",
          access: "public",
          noteId: "a",
          createdAt: 1,
          isEntryPoint: true,
        }),
      },
      {
        mode: "all",
        cursor: {
          lastCreatedAt: 10,
          lastId: "a",
        },
        hasNextPage: true,
      },
    );
    const values = await getAllValues(result);
    expect(values).toEqual([]);
  });
  it("publishes event for in range cursor", async () => {
    const result = await lib.subscribeToNotesUpdates(
      {
        session: createSession("admin"),
        pubSub: createPubSub({
          type: "NOTE_CHANGE_TITLE",
          access: "public",
          noteId: "a",
          createdAt: 10,
          isEntryPoint: true,
        }),
      },
      {
        mode: "all",
        cursor: {
          lastCreatedAt: 10,
          lastId: "a",
        },
        hasNextPage: false,
      },
    );
    const values = await getAllValues(result);
    expect(values).toEqual([
      {
        addedNodeId: null,
        mode: "all",
        removedNoteId: null,
        updatedNoteId: "a",
      },
    ]);
  });
});

describe("note search", () => {
  it("matches text on the first line of a note", async () => {
    const db = await initialize({
      dataPath: os.tmpdir(),
      databasePath: ":memory:",
    });
    const deps = {
      db,
      session: createSession("admin"),
      pubSub: createPubSub(),
    };
    await lib.createNote(deps, {
      title: "Tavern",
      content: "The innkeeper waters down the ale.\n\nSecond line.",
      isEntryPoint: false,
    });

    const matches = await lib.findPublicNotes(deps, "innkeeper");

    expect(matches.map((match) => match.title)).toEqual(["Tavern"]);
    await db.close();
  });

  it("re-indexes the first line of existing notes", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dr-notes-"));
    const databasePath = path.join(directory, "db.sqlite");
    fs.copyFileSync(
      path.join(__dirname, "..", "e2e", "fixtures", "data", "db.sqlite"),
      databasePath,
    );
    const db = await initialize({ dataPath: directory, databasePath });
    const deps = {
      db,
      session: createSession("admin"),
      pubSub: createPubSub(),
    };

    const matches = await lib.findPublicNotes(deps, "Lair");

    expect(matches[0].preview).toContain("\u0002Lair\u0003");
    await db.close();
    fs.removeSync(directory);
  });
});
