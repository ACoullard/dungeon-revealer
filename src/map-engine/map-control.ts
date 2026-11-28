import type { FogMode } from "../canvas-draw-utilities";
import type { SharedMapToolState } from "../map-tools/map-tool";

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
  /** The three.js tool state; `null` with the Pixi renderer. */
  getContext: () => SharedMapToolState | null;
};
