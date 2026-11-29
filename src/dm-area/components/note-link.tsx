import * as React from "react";
import { useNoteWindowActions } from "../token-info-aside";
import { useWindowContext } from "../token-info-aside/token-info-aside";

export const NoteLink = (props: {
  id?: string;
  children?: React.ReactNode;
}): React.ReactElement => {
  const windowId = useWindowContext();
  const noteWindowActions = useNoteWindowActions();
  const id = props.id ?? null;

  if (id === null) {
    return <>{props.children ?? null}</>;
  }

  return (
    <button
      type="button"
      className="cursor-pointer text-primary underline underline-offset-2 hover:text-primary/80"
      onClick={(ev) => {
        if (ev.ctrlKey || ev.metaKey) {
          noteWindowActions.showNoteInNewWindow(id);
        } else {
          noteWindowActions.showNoteInWindow(id, windowId);
        }
      }}
    >
      {props.children ?? id}
    </button>
  );
};
