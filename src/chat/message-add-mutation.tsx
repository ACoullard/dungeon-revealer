import * as React from "react";
import { graphql, useMutation } from "react-relay";
import { messageAddMutation } from "./__generated__/messageAddMutation.graphql";
import { useToast, Code } from "@chakra-ui/react";

const MessageAddMutationDocument = graphql`
  mutation messageAddMutation($input: ChatMessageCreateInput!) {
    chatMessageCreate(input: $input) {
      error {
        reason
      }
    }
  }
`;

export const useMessageAddMutation = () => {
  const showToast = useToast();

  const [mutation] = useMutation<messageAddMutation>(
    MessageAddMutationDocument,
  );
  const showTemplateError = React.useCallback(
    (reason: string) =>
      showToast({
        title: `Error while evaluating template`,
        description: (
          // @ts-expect-error: Chakra 1 prop types exceed TS 5's union complexity limit (TS2590)
          <Code
            overflowX="scroll"
            display="block"
            whiteSpace="pre"
            children={reason}
            background="transparent"
            color="white"
            marginInlineEnd="2"
          />
        ),
        status: "error",
        duration: null,
        isClosable: true,
        position: "top",
      }),
    [showToast],
  );
  return React.useCallback(
    (input: { rawContent: string; variables?: string }) => {
      mutation({
        variables: { input },
        onCompleted: (result) => {
          if (result.chatMessageCreate.error) {
            showTemplateError(result.chatMessageCreate.error.reason);
          }
        },
      });
    },
    [mutation, showTemplateError],
  );
};
