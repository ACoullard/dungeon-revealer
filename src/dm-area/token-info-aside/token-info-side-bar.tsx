import * as React from "react";
import * as ScrollableList from "../components/scrollable-list";
import {
  graphql,
  useLazyLoadQuery,
  usePaginationFragment,
  useSubscription,
} from "react-relay";
import { ErrorBoundary } from "../../error-boundary";
import { ConnectionHandler } from "relay-runtime";
import {
  Input,
  Box,
  InputLeftElement,
  InputGroup,
  InputRightElement,
  Button,
  FormControl,
  FormLabel,
  Switch,
} from "@chakra-ui/react";
import * as Icon from "../../feather-icons";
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
      <ScrollableList.List
        style={{ marginTop: 0 }}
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
          <ScrollableList.ListItem key={edge.node.id}>
            <ScrollableList.ListItemButton
              isActive={props.activeNoteId === edge.node.documentId}
              onClick={() => {
                if (props.activeNoteId !== edge.node.documentId) {
                  actions.showNoteInWindow(
                    edge.node.documentId,
                    props.windowId,
                  );
                }
              }}
            >
              {edge.node.title || "<Untitled Note>"}
            </ScrollableList.ListItemButton>
          </ScrollableList.ListItem>
        ))}
      </ScrollableList.List>
      <FormControl display="flex" alignItems="center" padding="2">
        <FormLabel htmlFor="show-entrypoints" mb="0">
          Show all notes
        </FormLabel>
        <Switch
          id="show-entrypoints"
          isChecked={props.showAll}
          onChange={(ev) => props.setShowAll(ev.target.checked)}
        />
      </FormControl>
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
  query: string;
  windowId: string;
  activeNoteId: string | null;
}) => {
  const actions = useNoteWindowActions();
  const { notesSearch } = useLazyLoadQuery<tokenInfoSideBar_SearchQuery>(
    TokenInfoSideBar_SearchQuery,
    { query: props.query },
    { fetchPolicy: "store-and-network" },
  );
  return (
    <ScrollableList.List>
      {notesSearch.edges.map((edge) => (
        <ScrollableList.ListItem key={edge.node.documentId}>
          <ScrollableList.ListItemButton
            isActive={props.activeNoteId === edge.node.documentId}
            onClick={() => {
              if (props.activeNoteId !== edge.node.documentId) {
                actions.showNoteInWindow(edge.node.documentId, props.windowId);
              }
            }}
          >
            {edge.node.title || "<Untitled Note>"}
          </ScrollableList.ListItemButton>
        </ScrollableList.ListItem>
      ))}
    </ScrollableList.List>
  );
};

const Notes = (props: {
  windowId: string;
  activeNoteId: string | null;
  showAll: boolean;
  setShowAll: (showAll: boolean) => void;
}) => {
  // The current list stays visible while the other one loads.
  const showAll = React.useDeferredValue(props.showAll);
  const notes = useLazyLoadQuery<tokenInfoSideBar_NotesQuery>(
    TokenInfoSideBar_NotesQuery,
    {
      filter: showAll ? "All" : "Entrypoint",
      key: `window-${props.windowId}`,
    },
    { fetchPolicy: "store-and-network" },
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
  // Previous results stay visible while new ones load.
  const searchedFilter = React.useDeferredValue(filter);

  return (
    <>
      <Box padding="2" height="50px" borderBottom="1px solid lightgray">
        <InputGroup size="sm">
          <InputLeftElement
            pointerEvents="none"
            children={<Icon.Search stroke="gray" boxSize="16px" />}
          />
          <Input
            placeholder="Search Note"
            value={filter}
            onChange={(ev) => setFilter(ev.target.value)}
          />
          {filter !== "" ? (
            <InputRightElement width="3.5rem">
              <Button h="1.5rem" size="xs" onClick={() => setFilter("")}>
                Clear
              </Button>
            </InputRightElement>
          ) : null}
        </InputGroup>
      </Box>
      <ErrorBoundary fallback={null}>
        <React.Suspense fallback={null}>
          {searchedFilter !== "" ? (
            <SearchResults
              query={searchedFilter}
              windowId={props.windowId}
              activeNoteId={props.activeNoteId}
            />
          ) : (
            <Notes
              windowId={props.windowId}
              activeNoteId={props.activeNoteId}
              showAll={showAll}
              setShowAll={setShowAll}
            />
          )}
        </React.Suspense>
      </ErrorBoundary>
    </>
  );
};
