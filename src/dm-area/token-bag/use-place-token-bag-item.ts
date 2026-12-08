import * as React from "react";
import { graphql, useMutation } from "react-relay";
import type { usePlaceTokenBagItemMutation } from "./__generated__/usePlaceTokenBagItemMutation.graphql";

const TokenBagItemPlaceMutation = graphql`
  mutation usePlaceTokenBagItemMutation($input: TokenBagItemPlaceInput!) {
    tokenBagItemPlace(input: $input) {
      mapTokenId
    }
  }
`;

/** Takes a Token Bag item out onto a map; `onPlaced` receives the id of the map token. */
export const usePlaceTokenBagItem = () => {
  const [commit] = useMutation<usePlaceTokenBagItemMutation>(
    TokenBagItemPlaceMutation,
  );
  return React.useCallback(
    (
      input: { id: string; mapId: string; x: number; y: number },
      onPlaced?: (mapTokenId: string) => void,
    ) =>
      commit({
        variables: { input },
        onCompleted: (data) => onPlaced?.(data.tokenBagItemPlace.mapTokenId),
      }),
    [commit],
  );
};
