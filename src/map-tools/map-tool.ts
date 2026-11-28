export type MapToolId =
  | "drag-pan-zoom-map-tool"
  | "brush-map-tool"
  | "area-select-map-tool"
  | "mark-area-map-tool"
  | "token-marker-map-tool"
  | "configure-grid-map-tool";

/** A tool for interacting with the map; its settings live in the tool's context. */
export type MapTool = { readonly id: MapToolId };

export const DragPanZoomMapTool: MapTool = { id: "drag-pan-zoom-map-tool" };
