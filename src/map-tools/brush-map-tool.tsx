import * as React from "react";
import * as io from "io-ts";
import { pipe, identity } from "fp-ts/lib/function";
import * as E from "fp-ts/lib/Either";
import type { MapTool } from "./map-tool";
import { BrushShape, FogMode } from "../canvas-draw-utilities";
import {
  PersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";

const BrushToolStateModel = io.type({
  brushSize: io.number,
  brushShape: io.union([
    io.literal(BrushShape.circle),
    io.literal(BrushShape.square),
  ]),
  fogMode: io.union([io.literal(FogMode.clear), io.literal(FogMode.shroud)]),
});

/** Brush size is in fog pixels. The fog mode also applies to the area tool. */
export type BrushToolState = io.TypeOf<typeof BrushToolStateModel>;

const createDefaultValue = (): BrushToolState => ({
  brushSize: 50,
  brushShape: BrushShape.circle,
  fogMode: FogMode.clear,
});

const brushToolStateModel: PersistedStateModel<BrushToolState> = {
  encode: (value) => JSON.stringify(value),
  decode: (value) =>
    pipe(
      io.string.decode(value),
      E.chainW((value) => E.parseJSON(value, identity)),
      E.chainW(BrushToolStateModel.decode),
      E.fold((err) => {
        if (value !== null) {
          console.log(
            "Error occurred while trying to decode value.\n" +
              JSON.stringify(err, null, 2),
          );
        }
        return createDefaultValue();
      }, identity),
    ),
};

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
