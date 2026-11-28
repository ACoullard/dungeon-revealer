import {
  Environment,
  Network,
  RecordSource,
  Store,
  Observable,
  GraphQLResponse,
  RequestParameters,
} from "relay-runtime";
import { Socket as IOSocket } from "socket.io-client";
import { createSocketIOGraphQLClient } from "@n1ru4l/socket-io-graphql-client";
import { applyAsyncIterableIteratorToSink } from "@n1ru4l/push-pull-async-iterable-iterator";
import { applyLiveQueryJSONDiffPatch } from "@n1ru4l/graphql-live-query-patch-jsondiffpatch";
import { Variables } from "react-relay";

/**
 * Live queries never complete. relay-hooks only publishes a query result once the
 * stream completes, unless the payload is flagged with `hasNext` (Relay itself ignores it).
 */
const markAsNonFinal = (response: GraphQLResponse): GraphQLResponse =>
  Array.isArray(response)
    ? response.map((payload) => Object.assign({}, payload, { hasNext: true }))
    : Object.assign({}, response, { hasNext: true });

export const createEnvironment = (socket: IOSocket) => {
  const networkInterface = createSocketIOGraphQLClient<GraphQLResponse>(socket);

  const executeOperation = (
    request: RequestParameters,
    variables: Variables,
  ): Observable<GraphQLResponse> => {
    if (!request.text) throw new Error("Missing document.");
    const { text: operation, name, operationKind } = request;

    return Observable.create<GraphQLResponse>((sink) =>
      applyAsyncIterableIteratorToSink(
        applyLiveQueryJSONDiffPatch(
          networkInterface.execute({
            operation,
            variables,
            operationName: name,
          }),
        ),
        operationKind === "query"
          ? { ...sink, next: (response) => sink.next(markAsNonFinal(response)) }
          : sink,
      ),
    );
  };

  const environment = new Environment({
    network: Network.create(executeOperation, executeOperation),
    // Released queries are not kept around, so non-live queries (e.g. note search)
    // are refetched when they are used again instead of showing stale results.
    store: new Store(new RecordSource(), { gcReleaseBufferSize: 0 }),
  });

  return environment;
};
