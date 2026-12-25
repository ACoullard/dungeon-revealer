import * as React from "react";
import {
  graphql,
  usePaginationFragment,
  usePreloadedQuery,
  useSubscription,
  type PreloadedQuery,
} from "react-relay";
import { ErrorBoundary } from "../../error-boundary";
import { useQueryReference } from "../../relay-utilities";
import { ConnectionHandler } from "relay-runtime";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { IconButton } from "@/components/icon-button";
import {
  SelectableList,
  SelectableListItem,
} from "@/components/selectable-list";
import { tokenInfoSideBar_NotesFragment$key } from "./__generated__/tokenInfoSideBar_NotesFragment.graphql";
import { tokenInfoSideBar_NotesQuery } from "./__generated__/tokenInfoSideBar_NotesQuery.graphql";
import { useNoteWindowActions } from ".";
import { tokenInfoSideBar_SearchQuery } from "./__generated__/tokenInfoSideBar_SearchQuery.graphql";
import { tokenInfoSideBar_NotesUpdatesSubscription } from "./__generated__/tokenInfoSideBar_NotesUpdatesSubscription.graphql";
import { useStaticRef } from "../../hooks/use-static-ref";

const TokenInfoSideBar_NotesFragment = graphql`
  fragment tokenInfoSideBar_NotesFragment on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 20 }
    cursor: { type: "String" }
    filter: { type: "NotesFilter" }
    key: { type: "String!" }
  )
  @refetchable(queryName: "tokenInfoSideBar_MoreNotesQuery") {
    notes(first: $count, after: $cursor, filter: $filter)
      @connection(
        key: "tokenInfoSideBar_notes"
        filters: []
        dynamicKey_UNSTABLE: $key
      ) {
      __id
      edges {
        node {
          id
          documentId
          title
        }
      }
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }
`;

const TokenInfoSideBar_NotesQuery = graphql`
  query tokenInfoSideBar_NotesQuery($filter: NotesFilter!, $key: String!) {
    ...tokenInfoSideBar_NotesFragment @arguments(filter: $filter, key: $key)
  }
`;

const TokenInfoSideBarRenderer = (props: {
  windowId: string;
  activeNoteId: string | null;
  notesRef: tokenInfoSideBar_NotesFragment$key;
  setShowAll: (showAll: boolean) => void;
  showAll: boolean;
}): React.ReactElement => {
  const { data, isLoadingNext, hasNext, loadNext } = usePaginationFragment(
    TokenInfoSideBar_NotesFragment,
    props.notesRef,
  );

  const _loadMore = () => {
    if (hasNext && !isLoadingNext) {
      loadNext(10);
    }
  };
  const elementRef = React.useRef<HTMLUListElement>(null);
  const actions = useNoteWindowActions();

  const newEdgeIdCounter = React.useRef(0);

  useSubscription<tokenInfoSideBar_NotesUpdatesSubscription>(
    useStaticRef(() => ({
      subscription: TokenInfoSideBar_NotesUpdatesSubscription,
      variables: {
        filter: props.showAll ? "All" : "Entrypoint",
        endCursor: data.notes.pageInfo.endCursor,
        hasNextPage: data.notes.pageInfo.hasNextPage,
      },
      updater: (store, payload) => {
        if (!payload) {
          return;
        }
        if (payload.notesUpdates.removedNoteId) {
          const connection = store.get(data.notes.__id);
          if (connection) {
            ConnectionHandler.deleteNode(
              connection,
              payload.notesUpdates.removedNoteId,
            );
          }
        }
        if (payload.notesUpdates.addedNode) {
          const connection = store.get(data.notes.__id);
          if (connection) {
            const edge = store
              .getRootField("notesUpdates")
              ?.getLinkedRecord("addedNode")
              ?.getLinkedRecord("edge");
            if (!edge) {
              return;
            }
            // we need to copy the fields at the other Subscription.notesUpdates.addedNode.edge field
            // will be mutated when the next subscription result is arriving
            const record = store.create(
              // prettier-ignore
              `${data.notes.__id}-${edge.getValue("cursor")!}-${++newEdgeIdCounter.current}`,
              "NoteEdge",
            );

            record.copyFieldsFrom(edge);

            if (payload.notesUpdates.addedNode.previousCursor) {
              ConnectionHandler.insertEdgeBefore(
                connection,
                record,
                payload.notesUpdates.addedNode.previousCursor,
              );
            } else if (
              // in case we don't have a previous cursor and there is no nextPage the edge must be added the last list item.
              connection
                ?.getLinkedRecord("pageInfo")
                ?.getValue("hasNextPage") === false
            ) {
              ConnectionHandler.insertEdgeAfter(connection, record);
            }
          }
        }
      },
    })),
  );

  return (
    <>
      <SelectableList
        ref={elementRef}
        onScroll={() => {
          if (elementRef.current) {
            const htmlElement = elementRef.current;
            if (
              htmlElement.offsetHeight + htmlElement.scrollTop >=
              0.95 * htmlElement.scrollHeight
            ) {
              _loadMore();
            }
          }
        }}
      >
        {data.notes.edges.map((edge) => (
          <SelectableListItem
            key={edge.node.id}
            isActive={props.activeNoteId === edge.node.documentId}
            onClick={() => {
              if (props.activeNoteId !== edge.node.documentId) {
                actions.showNoteInWindow(edge.node.documentId, props.windowId);
              }
            }}
          >
            <span className="truncate">
              {edge.node.title || "<Untitled Note>"}
            </span>
          </SelectableListItem>
        ))}
      </SelectableList>
      <div className="flex items-center gap-2 border-t p-3">
        <Switch
          id={`show-all-notes-${props.windowId}`}
          checked={props.showAll}
          onCheckedChange={props.setShowAll}
        />
        <Label htmlFor={`show-all-notes-${props.windowId}`}>
          Show all notes
        </Label>
      </div>
    </>
  );
};

const TokenInfoSideBar_SearchQuery = graphql`
  query tokenInfoSideBar_SearchQuery($query: String!) {
    notesSearch(first: 30, query: $query)
      @connection(key: "tokenInfoSideBar_notesSearch", filters: ["query"]) {
      __id
      edges {
        node {
          noteId
          documentId
          title
        }
      }
    }
  }
`;

const TokenInfoSideBar_NotesUpdatesSubscription = graphql`
  subscription tokenInfoSideBar_NotesUpdatesSubscription(
    $filter: NotesFilter!
    $endCursor: String!
    $hasNextPage: Boolean!
  ) {
    notesUpdates(
      filter: $filter
      endCursor: $endCursor
      hasNextPage: $hasNextPage
    ) {
      removedNoteId
      updatedNote {
        id
        title
        isEntryPoint
      }
      addedNode {
        previousCursor
        edge {
          cursor
          node {
            id
            documentId
            title
          }
        }
      }
    }
  }
`;

const SearchResults = (props: {
  queryReference: PreloadedQuery<tokenInfoSideBar_SearchQuery>;
  windowId: string;
  activeNoteId: string | null;
}) => {
  const actions = useNoteWindowActions();
  const { notesSearch } = usePreloadedQuery<tokenInfoSideBar_SearchQuery>(
    TokenInfoSideBar_SearchQuery,
    props.queryReference,
  );
  return (
    <SelectableList>
      {notesSearch.edges.map((edge) => (
        <SelectableListItem
          key={edge.node.documentId}
          isActive={props.activeNoteId === edge.node.documentId}
          onClick={() => {
            if (props.activeNoteId !== edge.node.documentId) {
              actions.showNoteInWindow(edge.node.documentId, props.windowId);
            }
          }}
        >
          <span className="truncate">
            {edge.node.title || "<Untitled Note>"}
          </span>
        </SelectableListItem>
      ))}
    </SelectableList>
  );
};

const Notes = (props: {
  queryReference: PreloadedQuery<tokenInfoSideBar_NotesQuery>;
  windowId: string;
  activeNoteId: string | null;
  showAll: boolean;
  setShowAll: (showAll: boolean) => void;
}) => {
  const notes = usePreloadedQuery<tokenInfoSideBar_NotesQuery>(
    TokenInfoSideBar_NotesQuery,
    props.queryReference,
  );
  return (
    <TokenInfoSideBarRenderer
      windowId={props.windowId}
      activeNoteId={props.activeNoteId}
      notesRef={notes}
      showAll={props.showAll}
      setShowAll={props.setShowAll}
    />
  );
};

export const TokenInfoSideBar = (props: {
  windowId: string;
  activeNoteId: string | null;
}): React.ReactElement => {
  const [filter, setFilter] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);
  const [searchQueryReference] =
    useQueryReference<tokenInfoSideBar_SearchQuery>(
      TokenInfoSideBar_SearchQuery,
      filter === "" ? null : { query: filter },
    );
  const [notesQueryReference] = useQueryReference<tokenInfoSideBar_NotesQuery>(
    TokenInfoSideBar_NotesQuery,
    { filter: showAll ? "All" : "Entrypoint", key: `window-${props.windowId}` },
  );

  return (
    <>
      <div className="flex h-12 shrink-0 items-center border-b px-2">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search notes"
            placeholder="Search Note"
            className="h-8 px-8"
            value={filter}
            onChange={(ev) => setFilter(ev.target.value)}
          />
          {filter !== "" ? (
            <IconButton
              label="Clear search"
              size="icon-xs"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setFilter("")}
            >
              <X />
            </IconButton>
          ) : null}
        </div>
      </div>
      <ErrorBoundary fallback={null}>
        <React.Suspense fallback={null}>
          {filter !== "" && searchQueryReference ? (
            <SearchResults
              queryReference={searchQueryReference}
              windowId={props.windowId}
              activeNoteId={props.activeNoteId}
            />
          ) : notesQueryReference ? (
            <Notes
              queryReference={notesQueryReference}
              windowId={props.windowId}
              activeNoteId={props.activeNoteId}
              showAll={showAll}
              setShowAll={setShowAll}
            />
          ) : null}
        </React.Suspense>
      </ErrorBoundary>
    </>
  );
};
