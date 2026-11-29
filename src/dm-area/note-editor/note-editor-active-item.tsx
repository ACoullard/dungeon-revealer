import * as React from "react";
import { graphql, useFragment, useMutation } from "react-relay";
import debounce from "lodash/debounce";
import type { noteEditorActiveItem_nodeFragment$key } from "./__generated__/noteEditorActiveItem_nodeFragment.graphql";
import { noteEditorActiveItemNoteUpdateContentMutation } from "./__generated__/noteEditorActiveItemNoteUpdateContentMutation.graphql";
import { HtmlContainer } from "../components/html-container";
import { useStaticRef } from "../../hooks/use-static-ref";

const NoteEditorActiveItem_NodeFragment = graphql`
  fragment noteEditorActiveItem_nodeFragment on Note {
    id
    title
    content
  }
`;

const NoteEditorActiveItemNoteUpdateContentMutation = graphql`
  mutation noteEditorActiveItemNoteUpdateContentMutation(
    $input: NoteUpdateContentInput!
  ) {
    noteUpdateContent(input: $input) {
      note {
        ...noteEditorActiveItem_nodeFragment
      }
    }
  }
`;

export const NoteEditorActiveItem = ({
  isEditMode,
  nodeRef,
  sideBarRef,
  editorOnResizeRef,
}: {
  isEditMode: boolean;
  toggleIsEditMode: () => void;
  nodeRef: noteEditorActiveItem_nodeFragment$key;
  sideBarRef: React.RefObject<HTMLDivElement | null>;
  editorOnResizeRef?: React.MutableRefObject<() => void>;
}): React.ReactElement => {
  const node = useFragment(NoteEditorActiveItem_NodeFragment, nodeRef);

  const [mutate] = useMutation<noteEditorActiveItemNoteUpdateContentMutation>(
    NoteEditorActiveItemNoteUpdateContentMutation,
  );

  const mutateRef = React.useRef(mutate);

  React.useEffect(() => {
    mutateRef.current = mutate;
  });

  const update = useStaticRef(() =>
    debounce(
      (content: string) =>
        mutateRef.current({
          variables: {
            input: { id: node.id, content },
          },
        }),
      500,
    ),
  );

  const [content, setContent] = React.useState(node.content || "");

  // We wanna auto-save the node only after the content has changed
  const previousContent = React.useRef(content);

  React.useEffect(() => {
    if (previousContent.current !== content) {
      update(content);
    }
    previousContent.current = content;
  }, [content]);

  return (
    <>
      {isEditMode ? (
        <div className="relative flex-1 pt-2" style={{ height: "inherit" }}>
          <React.Suspense
            fallback={
              <p className="p-4 text-sm text-muted-foreground">Loading…</p>
            }
          >
            <MarkdownEditor
              value={content}
              onChange={setContent}
              sideBarRef={sideBarRef}
              editorOnResizeRef={editorOnResizeRef}
            />
          </React.Suspense>
        </div>
      ) : (
        <div className="h-full grow overflow-y-auto px-4 pt-2">
          <HtmlContainer markdown={content} />
        </div>
      )}
    </>
  );
};

const MarkdownEditor = React.lazy(() =>
  import("../components/markdown-editor").then((mod) => ({
    default: mod.MarkdownEditor,
  })),
);
