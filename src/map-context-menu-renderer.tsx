import * as React from "react";
import { graphql, useFragment } from "react-relay";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useContextMenuState, useShowContextMenu } from "./map-context-menu";
import { useSelectedItems } from "./shared-token-state";
import { useMapTokenActions } from "./map-token-actions";
import { useTokenBagLinkActions } from "./dm-area/token-bag/use-token-bag-link-actions";
import { mapContextMenuRenderer_MapFragment$key } from "./__generated__/mapContextMenuRenderer_MapFragment.graphql";

const MapFragment = graphql`
  fragment mapContextMenuRenderer_MapFragment on Map {
    id
    tokens {
      id
      tokenBagItem {
        kind
      }
    }
    ...mapTokenActions_MapFragment
  }
`;

export const ContextMenuRenderer = (props: {
  map: mapContextMenuRenderer_MapFragment$key;
}) => {
  const map = useFragment(MapFragment, props.map);
  const tokenActions = useMapTokenActions(map);
  const tokenBagActions = useTokenBagLinkActions(map.id);
  const state = useContextMenuState();
  const showContextMenu = useShowContextMenu();
  const [selectedItems, clearSelectedItems] = useSelectedItems();
  const isOpen = state !== null;

  // Firefox fires contextmenu after the menu opened on pointerup, when the modal
  // menu has disabled pointer events, so it can land outside the map.
  React.useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const preventDefault = (ev: MouseEvent) => ev.preventDefault();
    document.addEventListener("contextmenu", preventDefault, true);
    return () =>
      document.removeEventListener("contextmenu", preventDefault, true);
  }, [isOpen]);

  if (state === null) {
    return null;
  }

  const singleTokenId =
    selectedItems.size === 1
      ? [...selectedItems][0]
      : selectedItems.size === 0 && state.target?.type === "token"
        ? state.target.id
        : null;
  const singleTokenBagItem = map.tokens.find(
    (token) => token.id === singleTokenId,
  )?.tokenBagItem;
  const tokenBagNode =
    singleTokenId === null ? null : (
      <>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => tokenBagActions.addToBag(singleTokenId, "TEMPLATE")}
        >
          Add to Token Bag as Template
        </DropdownMenuItem>
        {singleTokenBagItem?.kind === "UNIQUE" ? null : (
          <DropdownMenuItem
            onSelect={() => tokenBagActions.addToBag(singleTokenId, "UNIQUE")}
          >
            Add to Token Bag as Unique
          </DropdownMenuItem>
        )}
        {singleTokenBagItem ? (
          <DropdownMenuItem
            onSelect={() => tokenBagActions.unlink(singleTokenId)}
          >
            Unlink from Token Bag
          </DropdownMenuItem>
        ) : null}
      </>
    );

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
      <DropdownMenuContent align="start" className="min-w-40">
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
            {tokenBagNode}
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
            {tokenBagNode}
          </>
        ) : (
          pasteNode
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
