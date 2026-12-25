import * as React from "react";
import {
  useMutation,
  useQueryLoader,
  type PreloadedQuery,
  type PreloadFetchPolicy,
  type UseMutationConfig,
} from "react-relay";
import type {
  GraphQLTaggedNode,
  MutationParameters,
  OperationType,
  RecordProxy,
  VariablesOf,
} from "relay-runtime";

/**
 * Loads `query` whenever `variables` (or `fetchKey`) change, and disposes it
 * while `variables` is null. Loads run in a transition, so the previous
 * results stay visible until the new ones are ready.
 *
 * Prefer this over `useLazyLoadQuery`: each load gets its own query reference,
 * which retains its data until a newer one is rendered.
 */
export const useQueryReference = <TQuery extends OperationType>(
  query: GraphQLTaggedNode,
  variables: VariablesOf<TQuery> | null,
  options: { fetchPolicy?: PreloadFetchPolicy; fetchKey?: number } = {},
): [queryReference: PreloadedQuery<TQuery> | null, isPending: boolean] => {
  const [queryReference, loadQuery, disposeQuery] =
    useQueryLoader<TQuery>(query);
  const [isPending, startTransition] = React.useTransition();
  const fetchPolicy = options.fetchPolicy ?? "store-and-network";
  const variablesKey = JSON.stringify(variables);
  const { fetchKey } = options;

  React.useEffect(() => {
    const variables = JSON.parse(variablesKey) as VariablesOf<TQuery> | null;
    if (variables === null) {
      disposeQuery();
      return;
    }
    startTransition(() => loadQuery(variables, { fetchPolicy }));
  }, [variablesKey, fetchKey, fetchPolicy, loadQuery, disposeQuery]);

  return [queryReference ?? null, isPending];
};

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
