import { z } from "zod";
import * as Relay from "./relay-spec";
import type { SubscriptionField } from "gqtx";
import { t, type GraphQLContextType } from "../types-factory";
import * as notes from "../../notes-lib";
import * as util from "../../markdown-to-plain-text";

export const NOTE_URI = "Note" as const;

export const isTypeOfNote = (value: unknown): value is notes.NoteModelType =>
  notes.NoteModel.safeParse(value).success;

export type NoteModelType = notes.NoteModelType;

export const encodeNoteId = Relay.encodeId(NOTE_URI);

export const decodeNoteId = (id: string) => Relay.decodeTypedId(NOTE_URI, id);

export const GraphQLNoteType = t.objectType<notes.NoteModelType>({
  name: "Note",
  interfaces: [Relay.GraphQLNodeInterface],
  isTypeOf: isTypeOfNote,
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: ({ id }) => encodeNoteId(id),
    }),
    t.field({
      name: "documentId",
      type: t.NonNull(t.ID),
      resolve: (record) => record.id,
    }),
    t.field({
      name: "title",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.title,
    }),
    t.field({
      name: "content",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.content,
    }),
    t.field({
      name: "contentPreview",
      type: t.NonNull(t.String),
      resolve: (obj) =>
        util.shortenText(100)(util.markdownToPlainText(obj.content)),
    }),
    t.field({
      name: "createdAt",
      type: t.NonNull(t.Int),
      resolve: (obj) => obj.createdAt,
    }),
    t.field({
      name: "viewerCanEdit",
      type: t.NonNull(t.Boolean),
      resolve: (_, __, context) => context.session.role === "admin",
    }),
    t.field({
      name: "viewerCanShare",
      type: t.NonNull(t.Boolean),
      resolve: (obj) => obj.type === "public",
    }),
    t.field({
      name: "access",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.type,
    }),
    t.field({
      name: "isEntryPoint",
      type: t.NonNull(t.Boolean),
      resolve: (obj) => obj.isEntryPoint,
    }),
    t.field({
      name: "updatedAt",
      type: t.NonNull(t.Int),
      resolve: (obj) => obj.updatedAt,
    }),
  ],
});

type NoteEdgeType = {
  cursor: string;
  node: notes.NoteModelType;
};

type NoteConnectionType = {
  edges: NoteEdgeType[];
  pageInfo: {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    startCursor: string;
    endCursor: string;
  };
};

const GraphQLNoteEdgeType = t.objectType<NoteEdgeType>({
  name: "NoteEdge",
  fields: () => [
    t.field({
      name: "cursor",
      type: t.NonNull(t.String),
      resolve: (edge) => edge.cursor,
    }),
    t.field({
      name: "node",
      type: t.NonNull(GraphQLNoteType),
      resolve: (edge) => edge.node,
    }),
  ],
});

const GraphQLNoteConnectionType = t.objectType<NoteConnectionType>({
  name: "NoteConnection",
  fields: () => [
    t.field({
      name: "edges",
      type: t.NonNull(t.List(t.NonNull(GraphQLNoteEdgeType))),
      resolve: (connection) => connection.edges,
    }),
    t.field({
      name: "pageInfo",
      type: t.NonNull(Relay.GraphQLPageInfoType),
      resolve: (obj) => obj.pageInfo,
    }),
  ],
});

const notesConnectionCursor = Relay.createConnectionCursor(
  "NotesConnection",
  z.string(),
);

export const resolveNote = (context: GraphQLContextType, id: string) =>
  notes.getNoteById(context, id);

const GraphQLNoteSearchResultType = t.objectType<notes.NoteSearchMatchType>({
  name: "NoteSearchResultType",
  fields: () => [
    t.field({
      name: "noteId",
      type: t.NonNull(t.ID),
      resolve: (obj) => encodeNoteId(obj.noteId),
    }),
    t.field({
      name: "documentId",
      type: t.NonNull(t.ID),
      resolve: (obj) => obj.noteId,
    }),
    t.field({
      name: "title",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.title,
    }),
    t.field({
      name: "preview",
      description:
        "Excerpt of the matching content. Each match is wrapped in U+0002 (start) and U+0003 (end).",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.preview,
    }),
  ],
});

const GraphQLNoteSearchEdgeType = t.objectType<notes.NoteSearchMatchType>({
  name: "NoteSearchEdgeType",
  fields: () => [
    t.field({
      name: "cursor",
      type: t.NonNull(t.String),
      resolve: (obj) => obj.noteId,
    }),
    t.field({
      name: "node",
      type: t.NonNull(GraphQLNoteSearchResultType),
      resolve: (obj) => obj,
    }),
  ],
});

type NoteSearchConnectionType = {
  edges: notes.NoteSearchMatchType[];
};

const GraphQLNoteSearchConnectionType = t.objectType<NoteSearchConnectionType>({
  name: "NoteSearchConnection",
  fields: () => [
    t.field({
      name: "pageInfo",
      type: Relay.GraphQLPageInfoType,
      resolve: () => ({}),
    }),
    t.field({
      name: "edges",
      type: t.NonNull(t.List(t.NonNull(GraphQLNoteSearchEdgeType))),
      resolve: (obj) => obj.edges,
    }),
  ],
});

const GraphQLNotesFilterEnum = t.enumType<"entrypoint" | "all">({
  name: "NotesFilter",
  description: "A filter that can be applied to the paginated notes.",
  values: [
    {
      name: "Entrypoint",
      description: "Only return notes that are marked as entrypoints.",
      value: "entrypoint",
    },
    {
      name: "All",
      description: "Return all notes.",
      value: "all",
    },
  ],
});

export const queryFields = [
  t.field({
    name: "notes",
    type: t.NonNull(GraphQLNoteConnectionType),
    args: {
      first: t.arg(t.Int),
      after: t.arg(t.String),
      filter: t.arg(GraphQLNotesFilterEnum),
    },
    resolve: async (_, args, context) => {
      const cursor = notesConnectionCursor.decode(args.after);
      const first = Relay.decodeFirst(50, 10)(args.first);
      return Relay.buildConnectionObject({
        listData: await notes.getPaginatedNotes(context, {
          first: first + 1,
          onlyEntryPoints: args.filter === "entrypoint",
          cursor,
        }),
        amount: first,
        encodeCursor: notesConnectionCursor.encode,
      });
    },
  }),
  t.field({
    name: "notesSearch",
    type: t.NonNull(GraphQLNoteSearchConnectionType),
    args: {
      first: t.arg(t.Int),
      after: t.arg(t.String),
      query: t.arg(t.String),
    },
    resolve: async (_, args, context) => ({
      edges: await notes.findPublicNotes(context, args.query || ""),
    }),
  }),
  t.field({
    name: "note",
    type: GraphQLNoteType,
    args: {
      documentId: t.arg(t.NonNullInput(t.ID)),
    },
    extensions: {
      liveQuery: {
        collectResourceIdentifiers: (
          _: unknown,
          args: { documentId: string },
        ) => `Note:${args.documentId}`,
      },
    },
    resolve: (_, args, context) =>
      notes.getMaybeNoteById(context, args.documentId),
  }),
];

const GraphQLNoteCreateInput = t.inputObjectType({
  name: "NoteCreateInput",
  fields: () => ({
    title: {
      type: t.NonNullInput(t.String),
    },
    content: {
      type: t.NonNullInput(t.String),
    },
    isEntryPoint: {
      type: t.NonNullInput(t.Boolean),
    },
  }),
});

const GraphQLNoteCreateResult = t.objectType<{ note: notes.NoteModelType }>({
  name: "NoteCreateResult",
  fields: () => [
    t.field({
      name: "note",
      type: t.NonNull(GraphQLNoteType),
      resolve: (obj) => obj.note,
    }),
  ],
});

const GraphQLNoteDeleteInputType = t.inputObjectType({
  name: "NoteDeleteInput",
  fields: () => ({
    noteId: { type: t.NonNullInput(t.String) },
  }),
});

const GraphQLNoteDeleteResult = t.objectType<{ deletedNoteId: string }>({
  name: "NoteDeleteResult",
  fields: () => [
    t.field({
      name: "success",
      type: t.NonNull(t.Boolean),
      resolve: () => true,
    }),
    t.field({
      name: "deletedNoteId",
      type: t.NonNull(t.ID),
      resolve: (obj) => obj.deletedNoteId,
    }),
  ],
});

const GraphQLNoteUpdateContentInputType = t.inputObjectType({
  name: "NoteUpdateContentInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.String) },
    content: { type: t.NonNullInput(t.String) },
  }),
});

const GraphQLNoteUpdateAccessInputType = t.inputObjectType({
  name: "NoteUpdateAccessInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.String) },
    access: { type: t.NonNullInput(t.String) },
  }),
});

const GraphQLNoteUpdateIsEntryPointInputType = t.inputObjectType({
  name: "NoteUpdateIsEntryPointInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.String) },
    isEntryPoint: { type: t.NonNullInput(t.Boolean) },
  }),
});

const GraphQLNoteUpdateResult = t.objectType<{ note: notes.NoteModelType }>({
  name: "NoteUpdateResult",
  fields: () => [
    t.field({
      name: "note",
      type: GraphQLNoteType,
      resolve: (obj) => obj.note,
    }),
  ],
});

const GraphQLNoteUpdateTitleInputType = t.inputObjectType({
  name: "NoteUpdateTitleInput",
  fields: () => ({
    id: { type: t.NonNullInput(t.String) },
    title: { type: t.NonNullInput(t.String) },
  }),
});

export const mutationFields = [
  t.field({
    name: "noteCreate",
    type: t.NonNull(GraphQLNoteCreateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteCreateInput)),
    },
    resolve: async (_, { input }, context) => ({
      note: await notes.createNote(context, input),
    }),
  }),
  t.field({
    name: "noteDelete",
    type: t.NonNull(GraphQLNoteDeleteResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteDeleteInputType)),
    },
    resolve: async (_, { input }, context) => ({
      deletedNoteId: encodeNoteId(
        await notes.deleteNote(context, decodeNoteId(input.noteId)),
      ),
    }),
  }),
  t.field({
    name: "noteUpdateContent",
    type: t.NonNull(GraphQLNoteUpdateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteUpdateContentInputType)),
    },
    resolve: async (_, { input }, context) => ({
      note: await notes.getNoteById(
        context,
        await notes.updateNoteContent(context, {
          ...input,
          id: decodeNoteId(input.id),
        }),
      ),
    }),
  }),
  t.field({
    name: "noteUpdateTitle",
    type: t.NonNull(GraphQLNoteUpdateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteUpdateTitleInputType)),
    },
    resolve: async (_, { input }, context) => ({
      note: await notes.getNoteById(
        context,
        await notes.updateNoteTitle(context, {
          ...input,
          id: decodeNoteId(input.id),
        }),
      ),
    }),
  }),
  t.field({
    name: "noteUpdateAccess",
    type: t.NonNull(GraphQLNoteUpdateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteUpdateAccessInputType)),
    },
    resolve: async (_, { input }, context) => ({
      note: await notes.getNoteById(
        context,
        await notes.updateNoteAccess(context, {
          ...input,
          id: decodeNoteId(input.id),
        }),
      ),
    }),
  }),
  t.field({
    name: "noteUpdateIsEntryPoint",
    type: t.NonNull(GraphQLNoteUpdateResult),
    args: {
      input: t.arg(t.NonNullInput(GraphQLNoteUpdateIsEntryPointInputType)),
    },
    resolve: async (_, { input }, context) => ({
      note: await notes.getNoteById(
        context,
        await notes.updateNoteIsEntryPoint(context, {
          ...input,
          id: decodeNoteId(input.id),
        }),
      ),
    }),
  }),
];

const GraphQLNotesConnectionEdgeInsertionUpdateType = t.objectType<{
  previousNote: null | notes.NoteModelType;
  note: notes.NoteModelType;
}>({
  name: "NotesConnectionEdgeInsertionUpdate",
  description:
    "Describes where a edge should be inserted inside a NotesConnection.",
  fields: () => [
    t.field({
      name: "previousCursor",
      type: t.String,
      description:
        "The cursor of the item before which the node should be inserted.",
      resolve: (obj) =>
        obj.previousNote
          ? notesConnectionCursor.encode(obj.previousNote)
          : null,
    }),
    t.field({
      name: "edge",
      type: GraphQLNoteEdgeType,
      description: "The edge that should be inserted.",
      resolve: (obj) => ({
        cursor: notesConnectionCursor.encode(obj.note),
        node: obj.note,
      }),
    }),
  ],
});

const GraphQLNotesUpdatesType = t.objectType<{
  removedNoteId: null | string;
  addedNodeId: null | string;
  updatedNoteId: null | string;
  mode: "entrypoint" | "all";
}>({
  name: "NotesUpdates",
  description: "Describes update instructions for the NoteConnection type.",
  fields: () => [
    t.field({
      name: "addedNode",
      type: GraphQLNotesConnectionEdgeInsertionUpdateType,
      description: "A node that was added to the connection.",
      resolve: async (obj, _, context) => {
        if (!obj.addedNodeId) return null;
        const note = await notes.getNoteById(context, obj.addedNodeId);
        const [previousNote] = await notes.getPaginatedNotes(context, {
          first: 10,
          onlyEntryPoints: obj.mode === "entrypoint",
          cursor: { lastCreatedAt: note.createdAt, lastId: note.id },
        });
        return { previousNote: previousNote ?? null, note };
      },
    }),
    t.field({
      name: "updatedNote",
      type: GraphQLNoteType,
      description: "A note that was updated.",
      resolve: (obj, _, context) =>
        obj.updatedNoteId
          ? notes.getNoteById(context, obj.updatedNoteId)
          : null,
    }),
    t.field({
      name: "removedNoteId",
      type: t.ID,
      description: "A note that was removed.",
      resolve: (obj) =>
        obj.removedNoteId ? encodeNoteId(obj.removedNoteId) : null,
    }),
  ],
});

export const subscriptionFields: SubscriptionField<any, any, any, any>[] = [
  t.subscriptionField({
    name: "notesUpdates",
    type: t.NonNull(GraphQLNotesUpdatesType),
    args: {
      filter: t.arg(GraphQLNotesFilterEnum),
      endCursor: t.arg(t.NonNullInput(t.String)),
      hasNextPage: t.arg(t.NonNullInput(t.Boolean)),
    },
    subscribe: (_, args, context) =>
      notes.subscribeToNotesUpdates(context, {
        mode: args.filter ?? "entrypoint",
        cursor: notesConnectionCursor.decode(args.endCursor),
        hasNextPage: args.hasNextPage,
      }),
  }),
];
