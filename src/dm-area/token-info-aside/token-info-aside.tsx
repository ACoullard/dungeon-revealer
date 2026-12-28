import * as React from "react";
import {
  graphql,
  useFragment,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { ErrorBoundary } from "../../error-boundary";
import { useLiveQueryReference } from "../../relay-utilities";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus,
  Pencil,
  Save,
  Share2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { IconButton } from "@/components/icon-button";
import { useNoteWindows, useNoteWindowActions } from ".";
import { NoteEditorActiveItem } from "../note-editor/note-editor-active-item";
import type { tokenInfoAside_nodeQuery } from "./__generated__/tokenInfoAside_nodeQuery.graphql";
import { DraggableWindow, WindowOption } from "../../draggable-window";
import { tokenInfoAside_shareNoteMutation } from "./__generated__/tokenInfoAside_shareNoteMutation.graphql";
import { tokenInfoAside_permissionsPopUpFragment$key } from "./__generated__/tokenInfoAside_permissionsPopUpFragment.graphql";
import { useNoteTitleAutoSave } from "../../hooks/use-note-title-auto-save";
import { tokenInfoAside_noteUpdateAccessMutation } from "./__generated__/tokenInfoAside_noteUpdateAccessMutation.graphql";
import { TokenInfoSideBar } from "./token-info-side-bar";
import { tokenInfoAside_NoteCreateMutation } from "./__generated__/tokenInfoAside_NoteCreateMutation.graphql";
import { tokenInfoAside_NoteDeleteMutation } from "./__generated__/tokenInfoAside_NoteDeleteMutation.graphql";
import { useConfirmationDialog } from "../../hooks/use-confirmation-dialog";
import { useViewerRole } from "../../authenticated-app-shell";
import { tokenInfoAside_noteUpdateIsEntryPointMutation } from "./__generated__/tokenInfoAside_noteUpdateIsEntryPointMutation.graphql";
import { AddToTokenBagContextMenu } from "../token-bag/add-to-token-bag-menu";

const TokenInfoAside_permissionsPopUpFragment = graphql`
  fragment tokenInfoAside_permissionsPopUpFragment on Note {
    id
    access
    isEntryPoint
  }
`;

const TokenInfoAside_nodeQuery = graphql`
  query tokenInfoAside_nodeQuery($documentId: ID!) @live {
    note(documentId: $documentId) {
      id
      documentId
      title
      viewerCanEdit
      viewerCanShare
      ...noteEditorActiveItem_nodeFragment
      ...tokenInfoAside_permissionsPopUpFragment
    }
  }
`;

const TokenInfoAside_shareResourceMutation = graphql`
  mutation tokenInfoAside_shareNoteMutation($input: ShareResourceInput!) {
    shareResource(input: $input)
  }
`;

const TokenInfoAside_noteUpdateAccessMutation = graphql`
  mutation tokenInfoAside_noteUpdateAccessMutation(
    $input: NoteUpdateAccessInput!
  ) {
    noteUpdateAccess(input: $input) {
      note {
        id
        access
        viewerCanShare
      }
    }
  }
`;

const TokenInfoAside_nodeUpdateIsEntryPointMutation = graphql`
  mutation tokenInfoAside_noteUpdateIsEntryPointMutation(
    $input: NoteUpdateIsEntryPointInput!
  ) @raw_response_type {
    noteUpdateIsEntryPoint(input: $input) {
      note {
        id
        isEntryPoint
      }
    }
  }
`;

const TokenInfoAside_NoteDeleteMutation = graphql`
  mutation tokenInfoAside_NoteDeleteMutation($input: NoteDeleteInput!) {
    noteDelete(input: $input) {
      success
      deletedNoteId
    }
  }
`;

const TokenInfoAside_NoteCreateMutation = graphql`
  mutation tokenInfoAside_NoteCreateMutation($input: NoteCreateInput!) {
    noteCreate(input: $input) {
      note {
        id
        documentId
        title
        content
        access
      }
    }
  }
`;

const WindowContext = React.createContext("NON_EXISTING_WINDOW");
export const useWindowContext = () => React.useContext(WindowContext);

const TitleAutoSaveInput = (props: { id: string; title: string }) => {
  const [title, setTitle] = useNoteTitleAutoSave(props.id, props.title);
  return (
    <Input
      aria-label="Note title"
      className="h-8 max-w-[500px]"
      value={title}
      onChange={(ev) => setTitle(ev.target.value)}
    />
  );
};

const NoteAccessSettings = (props: {
  fragmentRef: tokenInfoAside_permissionsPopUpFragment$key;
}) => {
  const data = useFragment(
    TokenInfoAside_permissionsPopUpFragment,
    props.fragmentRef,
  );
  const [updateNoteAccess] =
    useMutation<tokenInfoAside_noteUpdateAccessMutation>(
      TokenInfoAside_noteUpdateAccessMutation,
    );
  const [updateIsEntryPoint] =
    useMutation<tokenInfoAside_noteUpdateIsEntryPointMutation>(
      TokenInfoAside_nodeUpdateIsEntryPointMutation,
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label>Access</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          className="w-full"
          value={data.access}
          onValueChange={(access) => {
            if (access === "admin" || access === "public") {
              updateNoteAccess({
                variables: { input: { id: data.id, access } },
              });
            }
          }}
        >
          <ToggleGroupItem value="admin" className="flex-1">
            DM only
          </ToggleGroupItem>
          <ToggleGroupItem value="public" className="flex-1">
            Everyone
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="is-entry-point-toggle" className="flex-col items-start">
          Entry point
          <span className="text-xs font-normal text-muted-foreground">
            Listed without "Show all notes".
          </span>
        </Label>
        <Switch
          id="is-entry-point-toggle"
          checked={data.isEntryPoint}
          onCheckedChange={(isEntryPoint) => {
            updateIsEntryPoint({
              variables: {
                input: { id: data.id, isEntryPoint },
              },
              optimisticResponse: {
                noteUpdateIsEntryPoint: {
                  note: {
                    id: data.id,
                    isEntryPoint,
                  },
                },
              },
            });
          }}
        />
      </div>
    </div>
  );
};

type WindowRendererProps = {
  windowId: string;
  noteId: string | null;
  close: () => void;
  focus: () => void;
  navigateNext: null | (() => void);
  navigateBack: null | (() => void);
  replaceCurrent: (noteId: string | null) => void;
  initialShowLibrary: boolean;
};

const WindowRenderer = (props: WindowRendererProps) => {
  // The current note stays visible while the next one loads.
  const [queryReference, isLoading] =
    useLiveQueryReference<tokenInfoAside_nodeQuery>(
      TokenInfoAside_nodeQuery,
      { documentId: props.noteId ?? "" },
      // Without a note, the query only reads the store, which is like skipping it.
      {
        fetchPolicy: props.noteId === null ? "store-only" : "store-and-network",
      },
    );
  return queryReference ? (
    <NoteWindow
      {...props}
      queryReference={queryReference}
      isLoading={isLoading}
    />
  ) : null;
};

const NoteWindow = (
  props: WindowRendererProps & {
    queryReference: PreloadedQuery<tokenInfoAside_nodeQuery>;
    isLoading: boolean;
  },
) => {
  const { isLoading } = props;
  const isSkipped = props.queryReference.variables.documentId === "";
  const { note: node } = usePreloadedQuery<tokenInfoAside_nodeQuery>(
    TokenInfoAside_nodeQuery,
    props.queryReference,
  );

  const [showLibrary, setShowLibrary] = React.useState(
    props.initialShowLibrary,
  );

  const [isEditMode, setIsEditMode] = React.useState(false);
  const sideBarRef = React.useRef<HTMLDivElement>(null);

  const [shareNoteMutation] = useMutation<tokenInfoAside_shareNoteMutation>(
    TokenInfoAside_shareResourceMutation,
  );

  const [createNoteMutation] = useMutation<tokenInfoAside_NoteCreateMutation>(
    TokenInfoAside_NoteCreateMutation,
  );
  const [deleteNoteMutation] = useMutation<tokenInfoAside_NoteDeleteMutation>(
    TokenInfoAside_NoteDeleteMutation,
  );

  const viewerRole = useViewerRole();
  const isDm = viewerRole === "DM";

  const canEditOptions: Array<WindowOption> =
    node?.viewerCanEdit && isDm
      ? [
          {
            onClick: () => setIsEditMode((isEditMode) => !isEditMode),
            title: isEditMode ? "Save" : "Edit",
            icon: isEditMode ? <Save /> : <Pencil />,
            isDisabled: !node,
          },
          {
            onClick: () => {
              showConfirmationDialog({
                header: "Delete Note",
                body: "Do you really want to delete this note?",
                cancelButtonText: "Abort",
                confirmButtonText: "Delete",
                onConfirm: () => {
                  const noteId = node.id;

                  deleteNoteMutation({
                    variables: {
                      input: { noteId },
                    },
                    onCompleted: () => {
                      props.replaceCurrent(null);
                      setIsEditMode(false);
                    },
                  });
                },
              });
            },
            title: "Delete note",
            icon: <Trash2 />,
            isDisabled: !node,
          },
          {
            title: "Edit access",
            icon: <Eye />,
            isDisabled: !node,
            popover: <NoteAccessSettings fragmentRef={node} />,
          },
        ]
      : [];

  const canShareOptions: Array<WindowOption> = node?.viewerCanShare
    ? [
        {
          onClick: () =>
            node
              ? shareNoteMutation({
                  variables: { input: { contentId: node.id } },
                })
              : () => undefined,
          title: "Share",
          icon: <Share2 />,
          isDisabled: !node,
        },
      ]
    : [];

  const options = [...canEditOptions, ...canShareOptions];

  // Ref with callback for resizing the editor.
  const editorOnResizeRef = React.useRef(() => undefined);

  const actions = useNoteWindowActions();
  const [confirmationDialog, showConfirmationDialog] = useConfirmationDialog();

  const createNewNote = () => {
    createNoteMutation({
      variables: {
        input: {
          title: "<Untitled Note>",
          content: "",
          isEntryPoint: true,
        },
      },
      onCompleted: (data) => {
        actions.showNoteInWindow(
          data.noteCreate.note.documentId,
          props.windowId,
        );
        setIsEditMode(true);
      },
    });
  };

  return (
    <WindowContext.Provider value={props.windowId}>
      {confirmationDialog}
      <DraggableWindow
        onMouseDown={props.focus}
        onKeyDown={(ev) => {
          ev.stopPropagation();
          if (ev.key !== "Escape") {
            return;
          }
          if (!isEditMode) {
            props.close();
          }
        }}
        headerLeftContent={
          <>
            <IconButton
              label="Note library"
              aria-pressed={showLibrary}
              onClick={() => setShowLibrary((showLibrary) => !showLibrary)}
            >
              <BookOpen />
            </IconButton>
            {isDm ? (
              <IconButton label="New note" onClick={createNewNote}>
                <FilePlus />
              </IconButton>
            ) : null}
            <IconButton
              label="Back"
              onClick={props.navigateBack || undefined}
              disabled={!props.navigateBack}
            >
              <ChevronLeft />
            </IconButton>
            <IconButton
              label="Forward"
              onClick={props.navigateNext || undefined}
              disabled={!props.navigateNext}
            >
              <ChevronRight />
            </IconButton>
          </>
        }
        headerContent={
          node ? (
            isEditMode ? (
              <TitleAutoSaveInput
                id={node.id}
                title={node.title}
                key={node.id}
              />
            ) : (
              <AddToTokenBagContextMenu
                source={{
                  type: "note",
                  id: node.documentId,
                  title: node.title,
                }}
              >
                <span>{node.title}</span>
              </AddToTokenBagContextMenu>
            )
          ) : isLoading ? (
            "Loading…"
          ) : isSkipped ? null : (
            "Not found"
          )
        }
        bodyContent={
          node ? (
            <AddToTokenBagContextMenu
              source={{ type: "note", id: node.documentId, title: node.title }}
              disabled={isEditMode}
            >
              <div className="h-full">
                <NoteEditorActiveItem
                  key={node.id}
                  isEditMode={isEditMode}
                  toggleIsEditMode={() =>
                    setIsEditMode((isEditMode) => !isEditMode)
                  }
                  nodeRef={node}
                  sideBarRef={sideBarRef}
                  editorOnResizeRef={editorOnResizeRef}
                />
                <div
                  ref={sideBarRef}
                  className="absolute top-1/4 left-full ml-3 w-[300px] rounded-lg border bg-background shadow-lg empty:hidden"
                />
              </div>
            </AddToTokenBagContextMenu>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              {isLoading ? (
                "Loading…"
              ) : isSkipped ? (
                viewerRole === "DM" ? (
                  <>
                    <p>Open a note from the library or create a new one.</p>
                    <Button size="sm" onClick={createNewNote}>
                      <FilePlus /> Create new note
                    </Button>
                  </>
                ) : (
                  <p>Open a note from the library.</p>
                )
              ) : (
                "This note no longer exists."
              )}
            </div>
          )
        }
        close={props.close}
        options={options}
        onDidResize={() => {
          editorOnResizeRef.current?.();
        }}
        sideBarContent={
          showLibrary ? (
            <TokenInfoSideBar
              windowId={props.windowId}
              activeNoteId={props.noteId}
            />
          ) : null
        }
      />
    </WindowContext.Provider>
  );
};

export const TokenInfoAside = () => {
  const noteWindowActions = useNoteWindowActions();
  const noteWindows = useNoteWindows();

  return (
    <>
      {noteWindows.windows.map((window) => (
        <ErrorBoundary key={window.id} fallback={null}>
          <React.Suspense fallback={null}>
            <WindowRenderer
              windowId={window.id}
              noteId={window.history[window.currentIndex]}
              navigateBack={
                window.currentIndex > 0
                  ? () => noteWindowActions.navigateBack(window.id)
                  : null
              }
              navigateNext={
                window.currentIndex < window.history.length - 1
                  ? () => noteWindowActions.navigateNext(window.id)
                  : null
              }
              replaceCurrent={(noteId: string | null) =>
                noteWindowActions.replaceCurrent(window.id, noteId)
              }
              close={() => noteWindowActions.destroyWindow(window.id)}
              focus={() => noteWindowActions.focusWindow(window.id)}
              initialShowLibrary={window.initialShowLibrary}
            />
          </React.Suspense>
        </ErrorBoundary>
      ))}
    </>
  );
};
