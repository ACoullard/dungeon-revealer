import * as React from "react";
import { Button } from "@/components/ui/button";
import { useNoteWindowActions } from "./dm-area/token-info-aside";
import { useShowSelectNoteModal } from "./dm-area/select-note-modal";

export const NoteReferenceField = (props: {
  value: string | null;
  onChange: (noteId: string | null) => void;
}) => {
  const noteWindowActions = useNoteWindowActions();
  const [selectNoteModal, showSelectNoteModal] = useShowSelectNoteModal();
  return (
    <div className="flex gap-2">
      {props.value ? (
        <>
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              props.value &&
              noteWindowActions.focusOrShowNoteInNewWindow(props.value)
            }
          >
            Open note
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => props.onChange(null)}
          >
            Remove
          </Button>
        </>
      ) : (
        <Button
          size="xs"
          variant="outline"
          onClick={() => showSelectNoteModal(props.onChange)}
        >
          Link note
        </Button>
      )}
      {selectNoteModal}
    </div>
  );
};
