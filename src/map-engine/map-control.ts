import type { FogMode } from "../canvas-draw-utilities";
import type { Rect } from "./display-view";

/** Lets the surrounding UI control the map renderer. */
export type MapControlInterface = {
  controls: {
    center: () => void;
    zoomIn: () => void;
    zoomOut: () => void;
  };
  fog: {
    /** Covers or reveals the whole map. */
    fill: (mode: FogMode) => void;
    /** Encodes the current fog as PNG. */
    exportImage: () => Promise<Blob>;
  };
  /** Renders the map with the fog as players see it. */
  exportImage: () => Promise<Blob>;
  /** Converts a position relative to the page viewport to image coordinates. */
  clientToImage: (point: [number, number]) => [number, number];
  /** The pointer position in image coordinates, `null` if the pointer is not on the map. */
  getPointerPosition: () => [number, number] | null;
  /** The image coordinates shown in the center of the view. */
  getViewCenter: () => [number, number];
  /** The area of the map shown on the canvas, in image coordinates. */
  getVisibleArea: () => Rect;
};
