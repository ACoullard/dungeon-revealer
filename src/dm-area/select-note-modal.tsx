import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HtmlContainer } from "./components/html-container";
import {
  graphql,
  useLazyLoadQuery,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { useQueryReference } from "../relay-utilities";
import { ErrorBoundary } from "../error-boundary";
import { selectNoteModal_NotesQuery } from "./__generated__/selectNoteModal_NotesQuery.graphql";
import { selectNoteModal_ActiveContentQuery } from "./__generated__/selectNoteModal_ActiveContentQuery.graphql";
import { NoteEditorSideBar } from "./note-editor/note-editor-side-bar";
import { selectNoteModal_NoteCreateMutation } from "./__generated__/selectNoteModal_NoteCreateMutation.graphql";

const SelectNoteModal_ReferenceQuery = graphql`
  query selectNoteModal_NotesQuery {
    ...noteEditorSideBar_notesFragment
  }
`;

const SelectNoteModal_ActiveContentQuery = graphql`
  query selectNoteModal_ActiveContentQuery($documentId: ID!) {
    note(documentId: $documentId) {
      id
      documentId
      content
    }
  }
`;

const NoteCreateMutation = graphql`
  mutation selectNoteModal_NoteCreateMutation($input: NoteCreateInput!) {
    noteCreate(input: $input) {
      note {
        id
        documentId
        title
        content
      }
    }
  }
`;

export const useShowSelectNoteModal = () => {
  const [modalNode, setModalNode] = React.useState<React.ReactNode>(null);
  const close = () => setModalNode(null);

  return [
    modalNode,
    React.useCallback((onSelectNote: (noteId: string) => void) => {
      setModalNode(
        <SelectNoteModal
          onSelectNote={(documentId) => {
            close();
            onSelectNote(documentId);
          }}
          onClose={close}
        />,
      );
    }, []),
  ] as const;
};

const ActiveNoteRenderer = (props: {
  activeNoteId: string;
  activeNoteDocumentId: string;
}): React.ReactElement | null => {
  const { note } = useLazyLoadQuery<selectNoteModal_ActiveContentQuery>(
    SelectNoteModal_ActiveContentQuery,
    { documentId: props.activeNoteDocumentId },
  );

  if (!note) {
    return null;
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
      <HtmlContainer markdown={note.content} />
    </div>
  );
};

type SelectNoteModalProps = {
  onSelectNote: (documentId: string) => void;
  onClose: () => void;
};

export const SelectNoteModal = (
  props: SelectNoteModalProps,
): React.ReactElement => {
  const [queryReference] = useQueryReference<selectNoteModal_NotesQuery>(
    SelectNoteModal_ReferenceQuery,
    {},
  );
  return (
    <ErrorBoundary fallback={null}>
      <React.Suspense fallback={null}>
        {queryReference ? (
          <SelectNoteModalContent {...props} queryReference={queryReference} />
        ) : null}
      </React.Suspense>
    </ErrorBoundary>
  );
};

const SelectNoteModalContent = (
  props: SelectNoteModalProps & {
    queryReference: PreloadedQuery<selectNoteModal_NotesQuery>;
  },
): React.ReactElement => {
  const sideBarData = usePreloadedQuery<selectNoteModal_NotesQuery>(
    SelectNoteModal_ReferenceQuery,
    props.queryReference,
  );
  const [activeNoteId, setActiveNoteId] = React.useState<{
    id: string;
    documentId: string;
  } | null>(null);
  const [mutate] =
    useMutation<selectNoteModal_NoteCreateMutation>(NoteCreateMutation);

  const attachNewNote = React.useCallback(() => {
    mutate({
      variables: {
        input: {
          title: "New Note",
          content: "",
          isEntryPoint: false,
        },
      },
      onCompleted: (data) => {
        props.onSelectNote(data.noteCreate.note.documentId);
      },
    });
  }, [mutate]);

  const attachExistingNote = React.useCallback(() => {
    if (!activeNoteId) return;
    props.onSelectNote(activeNoteId.documentId);
  }, [activeNoteId]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.onClose();
        }
      }}
    >
      <DialogContent className="flex h-[80vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>Link Note</DialogTitle>
          <DialogDescription>
            Select an existing note or create a new one.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-72 shrink-0 flex-col border-r">
            <NoteEditorSideBar
              notesRef={sideBarData}
              setActiveNoteId={setActiveNoteId}
              activeNoteId={activeNoteId}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            {activeNoteId ? (
              <ErrorBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <ActiveNoteRenderer
                    activeNoteId={activeNoteId.id}
                    activeNoteDocumentId={activeNoteId.documentId}
                  />
                </React.Suspense>
              </ErrorBoundary>
            ) : (
              <p className="m-auto text-sm text-muted-foreground">
                Select a note to preview it.
              </p>
            )}
          </div>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button variant="outline" onClick={props.onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={attachNewNote}>
            Create New Note
          </Button>
          <Button onClick={attachExistingNote} disabled={activeNoteId === null}>
            Link Note
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
