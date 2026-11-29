import * as React from "react";
import { z } from "zod";
import {
  jsonPersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";
import type { MapTool } from "./map-tool";

const TokenMarkerStateModel = z.object({
  tokenRadius: z.number(),
  tokenColor: z.string(),
  tokenText: z.string(),
  includeTokenText: z.boolean(),
  tokenCounter: z.number(),
  /* whether the value of tokenCounter should be appended to the tokenText */
  includeTokenCounter: z.boolean(),
});

type TokenMarkerState = z.infer<typeof TokenMarkerStateModel>;

type TokenMarkerContextValue = {
  state: TokenMarkerState;
  setState: React.Dispatch<React.SetStateAction<TokenMarkerState>>;
};

export const TokenMarkerContext =
  React.createContext<TokenMarkerContextValue | null>(null);

const createDefaultTokenMarkerState = (): TokenMarkerState => ({
  tokenColor: "#000000",
  tokenRadius: 100,
  tokenText: "",
  includeTokenText: false,
  tokenCounter: 1,
  includeTokenCounter: false,
});

const tokenMarkerPersistedStateModel = jsonPersistedStateModel(
  TokenMarkerStateModel,
  createDefaultTokenMarkerState,
);

export const TokenMarkerContextProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  const [state, setState] = usePersistedState(
    "tokenMarkerMapToolSettings",
    tokenMarkerPersistedStateModel,
  );
  const value = React.useMemo(() => ({ state, setState }), [state, setState]);
  return (
    <TokenMarkerContext.Provider value={value}>
      {props.children}
    </TokenMarkerContext.Provider>
  );
};

export const TokenMarkerMapTool: MapTool = { id: "token-marker-map-tool" };
