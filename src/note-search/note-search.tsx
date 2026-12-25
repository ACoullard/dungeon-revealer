import * as React from "react";
import { graphql, usePreloadedQuery, type PreloadedQuery } from "react-relay";
import { Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorBoundary } from "../error-boundary";
import { useQueryReference } from "../relay-utilities";
import { noteSearch_SearchQuery } from "./__generated__/noteSearch_SearchQuery.graphql";
import { useNoteWindowActions } from "../dm-area/token-info-aside";

const NoteSearch_SearchQuery = graphql`
  query noteSearch_SearchQuery($query: String!) {
    notesSearch(query: $query) {
      edges {
        node {
          documentId
          title
          preview
        }
      }
    }
  }
`;

/** Renders a search preview, whose matches are wrapped in U+0002 and U+0003. */
// eslint-disable-next-line no-control-regex -- the match markers are control characters.
const MATCH = /\u0002(.*?)\u0003/s;

const Preview = (props: { text: string }): React.ReactElement => (
  <>
    {props.text.split(MATCH).map((part, index) =>
      index % 2 === 1 ? (
        <mark key={index} className="rounded-sm bg-amber-200 px-0.5">
          {part}
        </mark>
      ) : (
        part
      ),
    )}
  </>
);

const NoteSearchResults = (props: {
  queryReference: PreloadedQuery<noteSearch_SearchQuery>;
  onSelect: (documentId: string) => void;
}) => {
  const { notesSearch } = usePreloadedQuery<noteSearch_SearchQuery>(
    NoteSearch_SearchQuery,
    props.queryReference,
  );
  if (
    props.queryReference.variables.query !== "" &&
    notesSearch.edges.length === 0
  ) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        No notes found.
      </p>
    );
  }
  return (
    <ul className="flex flex-col p-1">
      {notesSearch.edges.map((edge) => (
        <li key={edge.node.documentId}>
          <button
            type="button"
            className="flex w-full flex-col gap-0.5 rounded-md px-3 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => props.onSelect(edge.node.documentId)}
          >
            <span className="text-sm font-medium">{edge.node.title}</span>
            <span className="line-clamp-2 text-xs text-muted-foreground">
              <Preview text={edge.node.preview} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export const NoteSearch = (props: {
  close: () => void;
}): React.ReactElement => {
  const [query, setQuery] = React.useState("");
  const noteWindowActions = useNoteWindowActions();
  const [queryReference] = useQueryReference<noteSearch_SearchQuery>(
    NoteSearch_SearchQuery,
    { query },
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          props.close();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-[10%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        onContextMenu={(ev) => ev.stopPropagation()}
      >
        <DialogTitle className="sr-only">Search notes</DialogTitle>
        <DialogDescription className="sr-only">
          Search the titles and contents of all notes.
        </DialogDescription>
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="size-5 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            aria-label="Search notes"
            className="h-14 w-full bg-transparent text-lg outline-none placeholder:text-muted-foreground"
            onChange={(ev) => setQuery(ev.target.value)}
            value={query}
            placeholder="What are you looking for?"
          />
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <ErrorBoundary fallback={null}>
            <React.Suspense fallback={null}>
              {queryReference ? (
                <NoteSearchResults
                  queryReference={queryReference}
                  onSelect={(documentId) => {
                    noteWindowActions.focusOrShowNoteInNewWindow(documentId);
                    props.close();
                  }}
                />
              ) : null}
            </React.Suspense>
          </ErrorBoundary>
        </div>
      </DialogContent>
    </Dialog>
  );
};
