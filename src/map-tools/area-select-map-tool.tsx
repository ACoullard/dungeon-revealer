import * as React from "react";
import { z } from "zod";
import type { MapTool } from "./map-tool";
import {
  jsonPersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";

const AreaSelectModel = z.object({
  snapToGrid: z.boolean(),
});

type AreaSelectState = z.infer<typeof AreaSelectModel>;

type AreaSelectContextValue = {
  state: AreaSelectState;
  setState: React.Dispatch<React.SetStateAction<AreaSelectState>>;
};

const createDefaultValue = (): AreaSelectState => ({
  snapToGrid: false,
});

const areaSelectStateModel = jsonPersistedStateModel(
  AreaSelectModel,
  createDefaultValue,
);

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
