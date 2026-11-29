import { randomUUID } from "crypto";
import type { PubSub } from "@graphql-yoga/subscription";
import { map, filter, pipe } from "@graphql-yoga/subscription";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import type { DatabaseSync } from "node:sqlite";
import * as db from "./notes-db";
import * as noteImport from "./note-import";
import * as auth from "./auth";
import { markdownToPlainText } from "./markdown-to-plain-text";

export type NoteModelType = db.NoteModelType;
export const NoteModel = db.NoteModel;

export type NoteSearchMatchType = db.NoteSearchMatchType;

type DatabaseDependency = { db: DatabaseSync };
type NotesUpdatesDependency = { pubSub: PubSub<NotesPubSubConfig> };
type ReadDependencies = DatabaseDependency & auth.SessionDependency;
type WriteDependencies = ReadDependencies & NotesUpdatesDependency;

const applyNoteVisibility = (
  deps: auth.SessionDependency,
  note: db.NoteModelType,
) => {
  if (note.type === "admin") {
    auth.requireAdmin(deps);
  }
  return note;
};

export const getNoteById = (deps: ReadDependencies, id: string) => {
  auth.requireAuth(deps);
  return applyNoteVisibility(deps, db.getNoteById(deps, id));
};

export const getMaybeNoteById = (deps: ReadDependencies, id: string) => {
  auth.requireAuth(deps);
  const note = db.getMaybeNoteById(deps, id);
  return note ? applyNoteVisibility(deps, note) : null;
};

export const getPaginatedNotes = (
  deps: ReadDependencies,
  params: {
    /* amount of items to fetch */
    first: number;
    /* whether only entrypoints should be returned */
    onlyEntryPoints: boolean;
    /* cursor which can be used to fetch more */
    cursor: null | {
      /* createdAt date of the item after which items should be fetched */
      lastCreatedAt: number;
      /* id of the item after which items should be fetched */
      lastId: string;
    };
  },
) => {
  auth.requireAuth(deps);
  return db.getPaginatedNotes(deps, {
    ...params,
    onlyPublic: deps.session.role === "user",
  });
};

const publishNotesUpdate = (
  deps: NotesUpdatesDependency,
  payload: NotesUpdatesPayload,
) => deps.pubSub.publish("notesUpdates", payload);

export const createNote = (
  deps: WriteDependencies,
  params: { title: string; content: string; isEntryPoint: boolean },
) => {
  auth.requireAdmin(deps);
  const noteId = db.updateOrInsertNote(deps, {
    id: randomUUID(),
    title: params.title,
    content: params.content,
    access: "admin",
    sanitizedContent: markdownToPlainText(params.content),
    isEntryPoint: params.isEntryPoint,
  });
  const note = getNoteById(deps, noteId);
  publishNotesUpdate(deps, {
    type: "NOTE_CREATED",
    noteId: note.id,
    createdAt: note.createdAt,
    isEntryPoint: note.isEntryPoint,
    access: note.type,
  });
  return note;
};

/** Updates some fields of a note and returns the previous version. */
const updateNote = (
  deps: ReadDependencies,
  id: string,
  update: Partial<
    Pick<db.NoteModelType, "title" | "content" | "type" | "isEntryPoint">
  >,
) => {
  auth.requireAdmin(deps);
  const note = db.getNoteById(deps, id);
  const content = update.content ?? note.content;
  db.updateOrInsertNote(deps, {
    id,
    title: update.title ?? note.title,
    content,
    access: update.type ?? note.type,
    sanitizedContent: markdownToPlainText(content),
    isEntryPoint: update.isEntryPoint ?? note.isEntryPoint,
  });
  return note;
};

export const updateNoteContent = (
  deps: ReadDependencies,
  params: { id: string; content: string },
) => {
  updateNote(deps, params.id, { content: params.content });
  return params.id;
};

export const updateNoteAccess = async (
  deps: WriteDependencies & { liveQueryStore: InMemoryLiveQueryStore },
  params: { id: string; access: string },
) => {
  auth.requireAdmin(deps);
  const access = db.NoteAccessTypeModel.parse(params.access);
  const note = updateNote(deps, params.id, { type: access });
  if (note.type !== access) {
    publishNotesUpdate(deps, {
      type: "NOTE_CHANGE_ACCESS",
      noteId: note.id,
      createdAt: note.createdAt,
      access,
      isEntryPoint: note.isEntryPoint,
    });
    await deps.liveQueryStore.invalidate([`Note:${note.id}`]);
  }
  return note.id;
};

export const updateNoteIsEntryPoint = (
  deps: WriteDependencies,
  params: { id: string; isEntryPoint: boolean },
) => {
  const note = updateNote(deps, params.id, {
    isEntryPoint: params.isEntryPoint,
  });
  if (note.isEntryPoint !== params.isEntryPoint) {
    publishNotesUpdate(deps, {
      type: "NOTE_CHANGE_ENTRY_POINT",
      noteId: note.id,
      createdAt: note.createdAt,
      access: note.type,
      isEntryPoint: params.isEntryPoint,
    });
  }
  return note.id;
};

export const updateNoteTitle = (
  deps: WriteDependencies,
  params: { id: string; title: string },
) => {
  const note = updateNote(deps, params.id, { title: params.title });
  if (note.title !== params.title) {
    publishNotesUpdate(deps, {
      type: "NOTE_CHANGE_TITLE",
      noteId: note.id,
      createdAt: note.createdAt,
      access: note.type,
      isEntryPoint: note.isEntryPoint,
    });
  }
  return note.id;
};

export const deleteNote = (deps: WriteDependencies, noteId: string) => {
  auth.requireAdmin(deps);
  const note = db.getNoteById(deps, noteId);
  publishNotesUpdate(deps, {
    type: "NOTE_DELETED",
    noteId: note.id,
    createdAt: note.createdAt,
    isEntryPoint: note.isEntryPoint,
    access: note.type,
  });
  return db.deleteNote(deps, note.id);
};

export const findPublicNotes = (deps: ReadDependencies, query: string) => {
  auth.requireAuth(deps);
  return db.searchNotes(deps, query, deps.session.role === "user");
};

export const importNote = (deps: DatabaseDependency, content: string) => {
  const note = noteImport.parseNoteData(content);
  return db.updateOrInsertNote(deps, { ...note, access: "public" });
};

interface NotesChangedAccessPayload {
  type: "NOTE_CHANGE_ACCESS";
  noteId: string;
  createdAt: number;
  access: "admin" | "public";
  isEntryPoint: boolean;
}

interface NotesChangedIsEntryPointPayload {
  type: "NOTE_CHANGE_ENTRY_POINT";
  noteId: string;
  createdAt: number;
  isEntryPoint: boolean;
  access: "admin" | "public";
}

interface NotesChangedTitlePayload {
  type: "NOTE_CHANGE_TITLE";
  noteId: string;
  createdAt: number;
  isEntryPoint: boolean;
  access: "admin" | "public";
}

interface NotesDeletedNotePayload {
  type: "NOTE_DELETED";
  noteId: string;
  createdAt: number;
  isEntryPoint: boolean;
  access: "admin" | "public";
}

interface NotesCreatedNotePayload {
  type: "NOTE_CREATED";
  noteId: string;
  createdAt: number;
  isEntryPoint: boolean;
  access: "admin" | "public";
}

export type NotesUpdatesPayload =
  | NotesChangedAccessPayload
  | NotesChangedIsEntryPointPayload
  | NotesChangedTitlePayload
  | NotesDeletedNotePayload
  | NotesCreatedNotePayload;

export type NotesPubSubConfig = {
  notesUpdates: [NotesUpdatesPayload];
};

interface NoteCursor {
  lastId: string;
  lastCreatedAt: number;
}

/**
 * Whether the cursor a is located after cursor b
 */
export const isAfterCursor = (a: NoteCursor, b: null | NoteCursor) => {
  if (b === null) {
    return false;
  }
  if (a.lastCreatedAt === b.lastCreatedAt) {
    return a.lastId > b.lastId;
  }
  if (a.lastCreatedAt > b.lastCreatedAt) {
    return false;
  }
  return true;
};

export const subscribeToNotesUpdates = (
  deps: NotesUpdatesDependency & auth.SessionDependency,
  params: {
    mode: "all" | "entrypoint";
    cursor: null | {
      lastId: string;
      lastCreatedAt: number;
    };
    hasNextPage: boolean;
  },
) => {
  auth.requireAuth(deps);
  return pipe(
    deps.pubSub.subscribe("notesUpdates"),
    // skip all events that are after our last cursor
    // as those notes are not relevant for the client
    filter(
      (payload) =>
        !isAfterCursor(
          {
            lastId: payload.noteId,
            lastCreatedAt: payload.createdAt,
          },
          params.cursor,
        ) || !params.hasNextPage,
    ),
    map((payload) => {
      const hasAccess =
        (payload.access === "admin" && deps.session.role === "admin") ||
        payload.access === "public";

      switch (payload.type) {
        case "NOTE_CHANGE_ACCESS": {
          if (
            (params.mode === "entrypoint" && payload.isEntryPoint === false) ||
            deps.session.role === "admin"
          ) {
            return {
              addedNodeId: null,
              updatedNoteId: null,
              removedNoteId: null,
              mode: params.mode,
            };
          }
          // deps.session.role === "user"
          return {
            addedNodeId: payload.access === "public" ? payload.noteId : null,
            updatedNoteId: null,
            removedNoteId: payload.access === "admin" ? payload.noteId : null,
            mode: params.mode,
          };
        }
        case "NOTE_CHANGE_ENTRY_POINT": {
          if (params.mode === "all") {
            return {
              addedNodeId: null,
              updatedNoteId: null,
              removedNoteId: null,
              mode: params.mode,
            };
          }

          return {
            addedNodeId:
              hasAccess && payload.isEntryPoint ? payload.noteId : null,
            updatedNoteId: null,
            removedNoteId:
              hasAccess && !payload.isEntryPoint ? payload.noteId : null,
            mode: params.mode,
          };
        }
        case "NOTE_CHANGE_TITLE": {
          if (params.mode === "entrypoint" && payload.isEntryPoint === false) {
            return {
              addedNodeId: null,
              updatedNoteId: null,
              removedNoteId: null,
              mode: params.mode,
            };
          }
          return {
            addedNodeId: null,
            updatedNoteId: hasAccess ? payload.noteId : null,
            removedNoteId: null,
            mode: params.mode,
          };
        }
        case "NOTE_CREATED": {
          if (params.mode === "entrypoint" && payload.isEntryPoint === false) {
            return {
              addedNodeId: null,
              updatedNoteId: null,
              removedNoteId: null,
              mode: params.mode,
            };
          }

          return {
            addedNodeId: hasAccess ? payload.noteId : null,
            updatedNoteId: null,
            removedNoteId: null,
            mode: params.mode,
          };
        }
        case "NOTE_DELETED": {
          if (params.mode === "entrypoint" && payload.isEntryPoint === false) {
            return {
              addedNodeId: null,
              updatedNoteId: null,
              removedNoteId: null,
              mode: params.mode,
            };
          }

          return {
            addedNodeId: null,
            updatedNoteId: null,
            removedNoteId: hasAccess ? payload.noteId : null,
            mode: params.mode,
          };
        }
      }
    }),
    // micro optimization for not sending empty payloads where every field is null to the client.
    filter(
      (value): value is typeof value =>
        value.addedNodeId !== null ||
        value.removedNoteId !== null ||
        value.updatedNoteId !== null,
    ),
  );
};
