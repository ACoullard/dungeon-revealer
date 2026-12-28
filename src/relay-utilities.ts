import * as React from "react";
import {
  loadQuery,
  useMutation,
  useQueryLoader,
  useRelayEnvironment,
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
 * `useQueryReference` for `@live` queries. Relay only cancels the requests of
 * queries it compiles as live (`metadata.live`), which our `@live` directive
 * doesn't produce, so its hooks would release a live query's data while its
 * request keeps running. A later load with the same variables then joins that
 * request instead of fetching, and waits for an update to replace whatever
 * data the garbage collector removed meanwhile.
 *
 * Each load is disposed, cancelling its request, once a newer one is rendered
 * or the component unmounts.
 */
export const useLiveQueryReference = <TQuery extends OperationType>(
  query: GraphQLTaggedNode,
  variables: VariablesOf<TQuery> | null,
  options: {
    fetchPolicy?: "store-and-network" | "store-only";
    fetchKey?: number;
  } = {},
): [queryReference: PreloadedQuery<TQuery> | null, isPending: boolean] => {
  const environment = useRelayEnvironment();
  const [queryReference, setQueryReference] =
    React.useState<PreloadedQuery<TQuery> | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const [supersededReferences] = React.useState(
    () => new Set<PreloadedQuery<TQuery>>(),
  );
  const variablesKey = JSON.stringify(variables);
  const fetchPolicy = options.fetchPolicy ?? "store-and-network";
  const { fetchKey } = options;

  React.useEffect(() => {
    const variables = JSON.parse(variablesKey) as VariablesOf<TQuery> | null;
    const reference =
      variables === null
        ? null
        : loadQuery<TQuery>(environment, query, variables, { fetchPolicy });
    startTransition(() => setQueryReference(reference));
    return () => {
      if (reference) {
        supersededReferences.add(reference);
      }
    };
  }, [
    environment,
    query,
    variablesKey,
    fetchPolicy,
    fetchKey,
    supersededReferences,
  ]);

  React.useEffect(() => {
    for (const reference of supersededReferences) {
      if (reference !== queryReference) {
        reference.dispose();
        supersededReferences.delete(reference);
      }
    }
  }, [supersededReferences, queryReference]);

  // Declared after the loading effect, whose cleanup marks the last load superseded first.
  React.useEffect(
    () => () => {
      for (const reference of supersededReferences) {
        reference.dispose();
      }
      supersededReferences.clear();
    },
    [supersededReferences],
  );

  return [queryReference, isPending];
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
