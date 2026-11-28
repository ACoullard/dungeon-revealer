import * as React from "react";
import { useMutation, UseMutationConfig } from "react-relay";
import type {
  GraphQLTaggedNode,
  MutationParameters,
  RecordProxy,
} from "relay-runtime";

/**
 * Helper for resolving the wrapped GraphQL type of interfaces and unions
 * see https://github.com/relay-tools/relay-compiler-language-typescript/issues/186
 */
export const isAbstractGraphQLMemberType = <
  T extends { readonly __typename: string },
  A extends Exclude<T["__typename"], "%other">,
>(
  input: RecordProxy<T>,
  expectedType: A,
): input is RecordProxy<Extract<T, { readonly __typename: A }>> => {
  return input.getValue("__typename") === expectedType;
};

/**
 * Like react-relay's `useMutation`, but the returned function resolves with
 * the response once the mutation completes.
 */
export const useAsyncMutation = <TMutation extends MutationParameters>(
  mutation: GraphQLTaggedNode,
) => {
  const [commit, isInFlight] = useMutation<TMutation>(mutation);
  const commitAsync = React.useCallback(
    (config: Omit<UseMutationConfig<TMutation>, "onCompleted" | "onError">) =>
      new Promise<TMutation["response"]>((resolve, reject) => {
        commit({
          ...config,
          onCompleted: (response, errors) =>
            errors?.length ? reject(errors) : resolve(response),
          onError: reject,
        });
      }),
    [commit],
  );
  return [commitAsync, isInFlight] as const;
};
