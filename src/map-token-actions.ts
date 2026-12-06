import { graphql, useFragment, useMutation } from "react-relay";
import { MapTokenEntity } from "./map-typings";
import { useCopiedTokens } from "./map-context-menu";
import { mapTokenActions_MapFragment$key } from "./__generated__/mapTokenActions_MapFragment.graphql";
import { mapTokenActionsMapTokenRemoveManyMutation } from "./__generated__/mapTokenActionsMapTokenRemoveManyMutation.graphql";
import {
  mapTokenActionsMapTokenAddManyMutation,
  MapTokenAddManyTokenInput,
} from "./__generated__/mapTokenActionsMapTokenAddManyMutation.graphql";

const MapTokenRemoveManyMutation = graphql`
  mutation mapTokenActionsMapTokenRemoveManyMutation(
    $input: MapTokenRemoveManyInput!
  ) {
    mapTokenRemoveMany(input: $input)
  }
`;

const MapTokenAddManyMutation = graphql`
  mutation mapTokenActionsMapTokenAddManyMutation(
    $input: MapTokenAddManyInput!
  ) {
    mapTokenAddMany(input: $input)
  }
`;

const MapFragment = graphql`
  fragment mapTokenActions_MapFragment on Map {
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
      notes
      monsterId
    }
  }
`;

/** Copying, pasting and deleting the tokens of a map. Copied tokens are shared by the whole DM area. */
export const useMapTokenActions = (mapKey: mapTokenActions_MapFragment$key) => {
  const map = useFragment(MapFragment, mapKey);
  const [copiedTokens, setCopiedTokens] = useCopiedTokens();
  const [mapTokenRemoveMany] =
    useMutation<mapTokenActionsMapTokenRemoveManyMutation>(
      MapTokenRemoveManyMutation,
    );
  const [mapTokenAddMany] = useMutation<mapTokenActionsMapTokenAddManyMutation>(
    MapTokenAddManyMutation,
  );

  return {
    copiedTokenCount: copiedTokens.size,
    copy: (tokenIds: ReadonlySet<string>) => {
      const tokens = new Set<MapTokenEntity>();
      for (const token of map.tokens) {
        if (tokenIds.has(token.id)) {
          tokens.add({
            ...token,
            tokenImageId: token.tokenImage?.id ?? null,
            notes: token.notes ?? "",
            monsterId: token.monsterId ?? null,
            reference: token.referenceId
              ? { id: token.referenceId, type: "note" }
              : null,
          });
        }
      }
      setCopiedTokens(tokens);
    },
    /** Adds the copied tokens, keeping their arrangement, centered on `position`. */
    paste: (position: { x: number; y: number }) => {
      if (copiedTokens.size === 0) {
        return;
      }
      let centerX = 0;
      let centerY = 0;
      for (const token of copiedTokens) {
        centerX += token.x;
        centerY += token.y;
      }
      centerX /= copiedTokens.size;
      centerY /= copiedTokens.size;

      const tokens: Array<MapTokenAddManyTokenInput> = [];
      for (const token of copiedTokens) {
        tokens.push({
          x: position.x + token.x - centerX,
          y: position.y + token.y - centerY,
          rotation: token.rotation,
          color: token.color,
          label: token.label,
          radius: token.radius,
          isVisibleForPlayers: token.isVisibleForPlayers,
          isMovableByPlayers: token.isMovableByPlayers,
          isLocked: token.isLocked,
          tokenImageId: token.tokenImageId,
          notes: token.notes,
          monsterId: token.monsterId,
        });
      }
      mapTokenAddMany({
        variables: { input: { mapId: map.id, tokens } },
      });
    },
    remove: (tokenIds: ReadonlyArray<string>) => {
      mapTokenRemoveMany({
        variables: { input: { mapId: map.id, tokenIds } },
      });
    },
  };
};
