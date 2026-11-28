import * as React from "react";
import { commitLocalUpdate } from "relay-runtime";
import { useRelayEnvironment } from "relay-hooks";
import type { MapTokenEntity } from "./map-typings";

export type TokenChanges = Omit<Partial<MapTokenEntity>, "id">;

export const UpdateTokenContext = React.createContext<
  (id: string, props: TokenChanges) => void
>(() => undefined);

const scalarFields = [
  "x",
  "y",
  "radius",
  "rotation",
  "color",
  "label",
  "isLocked",
  "isVisibleForPlayers",
  "isMovableByPlayers",
] as const;

/**
 * Applies token changes to the local store, so every view shows them before
 * the server confirms them.
 */
export const useApplyTokenChangesLocally = () => {
  const environment = useRelayEnvironment();
  return React.useCallback(
    (id: string, changes: TokenChanges) =>
      commitLocalUpdate(environment, (store) => {
        const record = store.get(id);
        if (!record) {
          return;
        }
        for (const field of scalarFields) {
          const value = changes[field];
          if (value !== undefined) {
            record.setValue(value, field);
          }
        }
      }),
    [environment],
  );
};
