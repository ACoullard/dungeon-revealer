import * as React from "react";
import type { MapTool } from "./map-tool";

type MarkAreaToolContextValue = {
  onMarkArea: (point: [number, number]) => void;
};

export const MarkAreaToolContext =
  React.createContext<MarkAreaToolContextValue | null>(null);

export const MarkAreaMapTool: MapTool = { id: "mark-area-map-tool" };
