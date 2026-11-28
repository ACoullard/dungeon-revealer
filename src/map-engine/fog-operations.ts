import {
  applyFog,
  applyFogRectangle,
  applyInitialFog,
  BrushShape,
  FogMode,
} from "../canvas-draw-utilities";

export type Vector2D = [number, number];

/** An edit of the fog, in fog texture pixels. */
export type FogOperation =
  | {
      type: "dot";
      mode: FogMode;
      shape: BrushShape;
      size: number;
      at: Vector2D;
    }
  | {
      type: "line";
      mode: FogMode;
      shape: BrushShape;
      size: number;
      from: Vector2D;
      to: Vector2D;
    }
  | { type: "rectangle"; mode: FogMode; from: Vector2D; to: Vector2D }
  | { type: "fill"; mode: FogMode };

export const applyFogOperation = (
  context: OffscreenCanvasRenderingContext2D,
  operation: FogOperation,
) => {
  switch (operation.type) {
    case "dot":
      return applyInitialFog(
        operation.mode,
        operation.shape,
        operation.size,
        operation.at,
        context,
      );
    case "line":
      return applyFog(
        operation.mode,
        operation.shape,
        operation.size,
        operation.from,
        operation.to,
        context,
      );
    case "rectangle":
      return applyFogRectangle(
        operation.mode,
        operation.from,
        operation.to,
        context,
      );
    case "fill":
      return applyFogRectangle(
        operation.mode,
        [0, 0],
        [context.canvas.width, context.canvas.height],
        context,
      );
  }
};
