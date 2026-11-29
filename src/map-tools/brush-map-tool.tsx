import * as React from "react";
import { z } from "zod";
import type { MapTool } from "./map-tool";
import { BrushShape, FogMode } from "../canvas-draw-utilities";
import {
  jsonPersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";

const BrushToolStateModel = z.object({
  brushSize: z.number(),
  brushShape: z.enum(BrushShape),
  fogMode: z.enum(FogMode),
});

/** Brush size is in fog pixels. The fog mode also applies to the area tool. */
export type BrushToolState = z.infer<typeof BrushToolStateModel>;

const createDefaultValue = (): BrushToolState => ({
  brushSize: 50,
  brushShape: BrushShape.circle,
  fogMode: FogMode.clear,
});

const brushToolStateModel = jsonPersistedStateModel(
  BrushToolStateModel,
  createDefaultValue,
);

export type BrushToolContextValue = {
  state: BrushToolState;
  setState: React.Dispatch<React.SetStateAction<BrushToolState>>;
};

export const BrushToolContext =
  React.createContext<BrushToolContextValue | null>(null);

export const BrushToolContextProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  const [state, setState] = usePersistedState("brushTool", brushToolStateModel);
  const value = React.useMemo(() => ({ state, setState }), [state, setState]);
  return (
    <BrushToolContext.Provider value={value}>
      {props.children}
    </BrushToolContext.Provider>
  );
};

export const BrushMapTool: MapTool = { id: "brush-map-tool" };
