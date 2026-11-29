import * as React from "react";
import { graphql, useFragment, useMutation } from "react-relay";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MapTokenEntity } from "./map-typings";
import { useContextMenu } from "./map-context-menu";
import { useSelectedItems } from "./shared-token-state";
import { mapContextMenuRendererMapTokenRemoveManyMutation } from "./__generated__/mapContextMenuRendererMapTokenRemoveManyMutation.graphql";
import {
  mapContextMenuRendererMapTokenAddManyMutation,
  MapTokenAddManyTokenInput,
} from "./__generated__/mapContextMenuRendererMapTokenAddManyMutation.graphql";
import { mapContextMenuRenderer_MapFragment$key } from "./__generated__/mapContextMenuRenderer_MapFragment.graphql";

const MapContextMenuRendererMapTokenRemoveManyMutation = graphql`
  mutation mapContextMenuRendererMapTokenRemoveManyMutation(
    $input: MapTokenRemoveManyInput!
  ) {
    mapTokenRemoveMany(input: $input)
  }
`;

const MapContextMenuRendererMapTokenAddManyMutation = graphql`
  mutation mapContextMenuRendererMapTokenAddManyMutation(
    $input: MapTokenAddManyInput!
  ) {
    mapTokenAddMany(input: $input)
  }
`;

const MapFragment = graphql`
  fragment mapContextMenuRenderer_MapFragment on Map {
    id
    tokens {
      id
      x
      y
      rotation
      color
      label
      radius
      isVisibleForPlayers
      isMovableByPlayers
      isLocked
      tokenImage {
        id
      }
      referenceId
    }
  }
`;

export const ContextMenuRenderer = (props: {
  map: mapContextMenuRenderer_MapFragment$key;
}) => {
  const map = useFragment(MapFragment, props.map);

  const getTokens = React.useCallback(
    (tokenIds: Set<string>) => {
      const hits = new Map<string, MapTokenEntity>();
      for (const token of map.tokens) {
        if (tokenIds.has(token.id)) {
          hits.set(token.id, {
            ...token,
            tokenImageId: token.tokenImage?.id ?? null,
            reference: token.referenceId
              ? {
                  id: token.referenceId,
                  type: "note",
                }
              : null,
          });
        }
      }
      return hits;
    },
    [map.tokens],
  );

  const { state, copyContent, showContextMenu, setCopyContent } =
    useContextMenu();
  const [selectedItems, clearSelectedItems] = useSelectedItems();

  const [mapTokenDeleteMany] =
    useMutation<mapContextMenuRendererMapTokenRemoveManyMutation>(
      MapContextMenuRendererMapTokenRemoveManyMutation,
    );
  const [mapTokenAddMany] =
    useMutation<mapContextMenuRendererMapTokenAddManyMutation>(
      MapContextMenuRendererMapTokenAddManyMutation,
    );

  if (state === null) {
    return null;
  }

  const pasteNode = (
    <DropdownMenuItem
      disabled={copyContent.size === 0}
      onSelect={() => {
        let centerX = 0;
        let centerY = 0;
        for (const item of copyContent) {
          centerX += item.x;
          centerY += item.y;
        }
        centerX /= copyContent.size;
        centerY /= copyContent.size;

        const tokens: Array<MapTokenAddManyTokenInput> = [];
        for (const token of copyContent) {
          const centerRelativeX = token.x - centerX;
          const centerRelativeY = token.y - centerY;
          tokens.push({
            x: state.imagePosition.x + centerRelativeX,
            y: state.imagePosition.y + centerRelativeY,
            rotation: token.rotation,
            color: token.color,
            label: token.label,
            radius: token.radius,
            isVisibleForPlayers: token.isVisibleForPlayers,
            isMovableByPlayers: token.isMovableByPlayers,
            isLocked: token.isLocked,
            tokenImageId: token.tokenImageId,
          });
        }
        mapTokenAddMany({
          variables: {
            input: {
              mapId: map.id,
              tokens,
            },
          },
        });
      }}
    >
      Paste Token
      {copyContent.size <= 1 ? "" : `s (${copyContent.size})`}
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
            <DropdownMenuItem
              onSelect={() => {
                const tokenIds = new Set(selectedItems.keys());
                const tokens = getTokens(tokenIds);
                setCopyContent(new Set(tokens.values()));
              }}
            >
              Copy tokens ({selectedItems.size})
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                clearSelectedItems();
                mapTokenDeleteMany({
                  variables: {
                    input: {
                      mapId: map.id,
                      tokenIds: Array.from(selectedItems.keys()),
                    },
                  },
                });
              }}
            >
              Delete tokens ({selectedItems.size})
            </DropdownMenuItem>
          </>
        ) : state.target?.type === "token" ? (
          <>
            <DropdownMenuItem
              onSelect={() => {
                if (state.target?.id) {
                  const tokens = getTokens(new Set([state.target.id]));
                  setCopyContent(new Set(tokens.values()));
                }
              }}
            >
              Copy Token
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                if (state.target?.id) {
                  mapTokenDeleteMany({
                    variables: {
                      input: {
                        mapId: map.id,
                        tokenIds: [state.target.id],
                      },
                    },
                  });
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
