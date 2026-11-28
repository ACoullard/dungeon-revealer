import * as React from "react";
import * as io from "io-ts";
import { identity, pipe } from "fp-ts/function";
import * as E from "fp-ts/Either";
import {
  PersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";
import type { MapTool } from "./map-tool";

const TokenMarkerStateModel = io.type({
  tokenRadius: io.number,
  tokenColor: io.string,
  tokenText: io.string,
  includeTokenText: io.boolean,
  tokenCounter: io.number,
  /* whether the value of tokenCounter should be appended to the tokenText */
  includeTokenCounter: io.boolean,
});

type TokenMarkerState = io.TypeOf<typeof TokenMarkerStateModel>;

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

const tokenMarkerPersistedStateModel: PersistedStateModel<TokenMarkerState> = {
  encode: (value) => JSON.stringify(value),
  decode: (value) =>
    pipe(
      io.string.decode(value),
      E.chainW((value) => E.parseJSON(value, E.toError)),
      E.chainW(TokenMarkerStateModel.decode),
      E.fold((err) => {
        if (value !== null) {
          console.log(
            "Error occurred while trying to decode value.\n" +
              JSON.stringify(err, null, 2),
          );
        }
        return createDefaultTokenMarkerState();
      }, identity),
    ),
};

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
