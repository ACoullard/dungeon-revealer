import * as React from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useContextMenuState, useShowContextMenu } from "./map-context-menu";
import { useSelectedItems } from "./shared-token-state";
import { useMapTokenActions } from "./map-token-actions";
import { mapTokenActions_MapFragment$key } from "./__generated__/mapTokenActions_MapFragment.graphql";

export const ContextMenuRenderer = (props: {
  map: mapTokenActions_MapFragment$key;
}) => {
  const tokenActions = useMapTokenActions(props.map);
  const state = useContextMenuState();
  const showContextMenu = useShowContextMenu();
  const [selectedItems, clearSelectedItems] = useSelectedItems();

  if (state === null) {
    return null;
  }

  const { copiedTokenCount } = tokenActions;
  const pasteNode = (
    <DropdownMenuItem
      disabled={copiedTokenCount === 0}
      onSelect={() => tokenActions.paste(state.imagePosition)}
    >
      Paste Token
      {copiedTokenCount <= 1 ? "" : `s (${copiedTokenCount})`}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu
      // Remounts the menu at a new position for every context menu event.
      key={`${state.clientPosition.x}:${state.clientPosition.y}`}
      open
      onOpenChange={(open) => {
        if (!open) {
          showContextMenu(null);
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          className="fixed size-0"
          style={{ left: state.clientPosition.x, top: state.clientPosition.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="min-w-40"
        onContextMenu={(ev) => ev.preventDefault()}
      >
        {selectedItems.size ? (
          <>
            {pasteNode}
            <DropdownMenuItem onSelect={() => tokenActions.copy(selectedItems)}>
              Copy tokens ({selectedItems.size})
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                clearSelectedItems();
                tokenActions.remove(Array.from(selectedItems));
              }}
            >
              Delete tokens ({selectedItems.size})
            </DropdownMenuItem>
          </>
        ) : state.target?.type === "token" ? (
          <>
            <DropdownMenuItem
              onSelect={() => {
                if (state.target) {
                  tokenActions.copy(new Set([state.target.id]));
                }
              }}
            >
              Copy Token
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                if (state.target) {
                  tokenActions.remove([state.target.id]);
                }
              }}
            >
              Delete
            </DropdownMenuItem>
          </>
        ) : (
          pasteNode
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
