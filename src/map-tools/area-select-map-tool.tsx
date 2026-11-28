import * as React from "react";
import * as io from "io-ts";
import { pipe, identity } from "fp-ts/lib/function";
import * as E from "fp-ts/lib/Either";
import type { MapTool } from "./map-tool";
import {
  PersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";

const AreaSelectModel = io.type({
  snapToGrid: io.boolean,
});

type AreaSelectState = io.TypeOf<typeof AreaSelectModel>;

type AreaSelectContextValue = {
  state: AreaSelectState;
  setState: React.Dispatch<React.SetStateAction<AreaSelectState>>;
};

const createDefaultValue = (): AreaSelectState => ({
  snapToGrid: false,
});

const areaSelectStateModel: PersistedStateModel<AreaSelectState> = {
  encode: (value) => JSON.stringify(value),
  decode: (value) =>
    pipe(
      io.string.decode(value),
      E.chainW((value) => E.parseJSON(value, identity)),
      E.chainW(AreaSelectModel.decode),
      E.fold((err) => {
        if (value !== null) {
          console.log(
            "Error occured while trying to decode value.\n" +
              JSON.stringify(err, null, 2),
          );
        }
        return createDefaultValue();
      }, identity),
    ),
};

export const AreaSelectContext =
  React.createContext<AreaSelectContextValue | null>(null);

export const AreaSelectContextProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  const [state, setState] = usePersistedState(
    "areaSelectTool",
    areaSelectStateModel,
  );

  const value = React.useMemo(
    () => ({
      state,
      setState,
    }),
    [state, setState],
  );

  return (
    <AreaSelectContext.Provider value={value}>
      {props.children}
    </AreaSelectContext.Provider>
  );
};

export const AreaSelectMapTool: MapTool = { id: "area-select-map-tool" };
