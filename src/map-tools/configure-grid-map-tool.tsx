import * as React from "react";
import type { MapTool } from "./map-tool";

export type ConfigureMapToolState = {
  offsetY: number;
  offsetX: number;
  columnWidth: number;
  columnHeight: number;
};

type ConfigureGridMapToolContextValue = {
  state: ConfigureMapToolState;
  setState: React.Dispatch<React.SetStateAction<ConfigureMapToolState>>;
};

export const ConfigureGridMapToolContext =
  React.createContext<ConfigureGridMapToolContextValue | null>(null);

export const ConfigureGridMapTool: MapTool = { id: "configure-grid-map-tool" };
