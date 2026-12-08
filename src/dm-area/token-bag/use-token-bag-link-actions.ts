import { graphql, useMutation } from "react-relay";
import { useRequiredContext } from "../../hooks/use-required-context";
import { TokenBagContext, type TokenBagItemKind } from "./token-bag-context";
import type { useTokenBagLinkActionsCreateMutation } from "./__generated__/useTokenBagLinkActionsCreateMutation.graphql";
import type { useTokenBagLinkActionsUnlinkMutation } from "./__generated__/useTokenBagLinkActionsUnlinkMutation.graphql";

const TokenBagItemCreateMutation = graphql`
  mutation useTokenBagLinkActionsCreateMutation(
    $input: TokenBagItemCreateInput!
  ) {
    tokenBagItemCreate(input: $input) {
      tokenBagItem {
        id
      }
    }
  }
`;

const MapTokenUnlinkMutation = graphql`
  mutation useTokenBagLinkActionsUnlinkMutation(
    $input: MapTokenReferenceInput!
  ) {
    mapTokenUnlink(input: $input)
  }
`;

/** Puts map tokens into the Token Bag and detaches them from it. */
export const useTokenBagLinkActions = (mapId: string) => {
  const { setEditor } = useRequiredContext(TokenBagContext);
  const [create] = useMutation<useTokenBagLinkActionsCreateMutation>(
    TokenBagItemCreateMutation,
  );
  const [unlink] = useMutation<useTokenBagLinkActionsUnlinkMutation>(
    MapTokenUnlinkMutation,
  );

  return {
    /** Copies the token into the bag and opens the new item for editing. A unique item gets linked to the token. */
    addToBag: (tokenId: string, kind: TokenBagItemKind) =>
      create({
        variables: { input: { kind, fromMapToken: { mapId, tokenId } } },
        onCompleted: (data) =>
          setEditor({
            type: "edit",
            id: data.tokenBagItemCreate.tokenBagItem.id,
          }),
      }),
    unlink: (tokenId: string) =>
      unlink({ variables: { input: { mapId, tokenId } } }),
  };
};
