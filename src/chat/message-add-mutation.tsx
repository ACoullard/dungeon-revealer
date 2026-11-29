import * as React from "react";
import { graphql, useMutation } from "react-relay";
import { messageAddMutation } from "./__generated__/messageAddMutation.graphql";
import { toast } from "sonner";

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
  const [mutation] = useMutation<messageAddMutation>(
    MessageAddMutationDocument,
  );
  return React.useCallback(
    (input: { rawContent: string; variables?: string }) => {
      mutation({
        variables: { input },
        onCompleted: (result) => {
          if (result.chatMessageCreate.error) {
            toast.error("Error while evaluating template", {
              description: (
                <pre className="overflow-x-auto font-mono text-xs">
                  {result.chatMessageCreate.error.reason}
                </pre>
              ),
              duration: Infinity,
            });
          }
        },
      });
    },
    [mutation],
  );
};
