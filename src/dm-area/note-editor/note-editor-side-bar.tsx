import * as React from "react";
import { graphql, useLazyLoadQuery, usePaginationFragment } from "react-relay";
import { ErrorBoundary } from "../../error-boundary";
import type { noteEditorSideBar_notesFragment$key } from "./__generated__/noteEditorSideBar_notesFragment.graphql";
import { Input } from "@/components/ui/input";
import {
  SelectableList,
  SelectableListItem,
} from "@/components/selectable-list";
import { noteEditorSideBar_searchQuery } from "./__generated__/noteEditorSideBar_searchQuery.graphql";

const NoteEditorSideBar_notesFragment = graphql`
  fragment noteEditorSideBar_notesFragment on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 20 }
    cursor: { type: "String" }
  )
  @refetchable(queryName: "noteEditorSideBar_MoreNotesQuery") {
    notes(first: $count, after: $cursor)
      @connection(key: "noteEditorSideBar_notes", filters: []) {
      edges {
        node {
          id
          documentId
          title
        }
      }
    }
  }
`;

const NotesRenderer = (props: {
  notesRef: noteEditorSideBar_notesFragment$key;
  setActiveItem: (id: { id: string; documentId: string }) => void;
  activeItemId: { id: string; documentId: string } | null;
}): React.ReactElement => {
  const { data, isLoadingNext, hasNext, loadNext } = usePaginationFragment(
    NoteEditorSideBar_notesFragment,
    props.notesRef,
  );

  const _loadMore = () => {
    if (hasNext && !isLoadingNext) {
      loadNext(10);
    }
  };

  const elementRef = React.useRef<HTMLUListElement>(null);

  return (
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
          isActive={props.activeItemId?.documentId === edge.node.documentId}
          onClick={() => {
            props.setActiveItem(edge.node);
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

const NoteEditorSideBar_SearchQuery = graphql`
  query noteEditorSideBar_searchQuery($query: String!) {
    notesSearch(first: 30, query: $query)
      @connection(key: "noteEditorSideBar_notesSearch", filters: ["query"]) {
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

const NoteSearchResults = (props: {
  query: string;
  setActiveNoteId: (activeItemId: { id: string; documentId: string }) => void;
  activeNoteId: { id: string; documentId: string } | null;
}) => {
  const { notesSearch } = useLazyLoadQuery<noteEditorSideBar_searchQuery>(
    NoteEditorSideBar_SearchQuery,
    { query: props.query },
    { fetchPolicy: "store-and-network" },
  );
  return (
    <SelectableList>
      {notesSearch.edges.map((edge) => (
        <SelectableListItem
          key={edge.node.documentId}
          isActive={props.activeNoteId?.documentId === edge.node.documentId}
          onClick={() => {
            props.setActiveNoteId({
              id: edge.node.noteId,
              documentId: edge.node.documentId,
            });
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

export const NoteEditorSideBar = (props: {
  setActiveNoteId: (activeItemId: { id: string; documentId: string }) => void;
  activeNoteId: { id: string; documentId: string } | null;
  notesRef: noteEditorSideBar_notesFragment$key;
}): React.ReactElement => {
  const [filter, setFilter] = React.useState("");
  // Previous results stay visible while new ones load.
  const searchedFilter = React.useDeferredValue(filter);

  const notes = (
    <NotesRenderer
      notesRef={props.notesRef}
      activeItemId={props.activeNoteId}
      setActiveItem={props.setActiveNoteId}
    />
  );

  return (
    <>
      <div className="px-3 pt-3">
        <Input
          aria-label="Search notes"
          placeholder="Search"
          value={filter}
          onChange={(ev) => setFilter(ev.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === "Escape" && filter !== "") {
              ev.stopPropagation();
              setFilter("");
            }
          }}
        />
      </div>
      {searchedFilter === "" ? (
        notes
      ) : (
        <ErrorBoundary fallback={notes}>
          <React.Suspense fallback={notes}>
            <NoteSearchResults
              query={searchedFilter}
              setActiveNoteId={props.setActiveNoteId}
              activeNoteId={props.activeNoteId}
            />
          </React.Suspense>
        </ErrorBoundary>
      )}
    </>
  );
};
