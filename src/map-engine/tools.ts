import type { Graphics } from "pixi.js";
import { BrushShape, FogMode } from "../canvas-draw-utilities";
import type { FogLayer } from "./fog-layer";
import type { Vector2D } from "./fog-operations";

export type GridSnap = {
  offsetX: number;
  offsetY: number;
  columnWidth: number;
  columnHeight: number;
};

export type EngineTool =
  | { type: "pan" }
  | {
      type: "brush";
      mode: FogMode;
      shape: BrushShape;
      /** Brush size in fog pixels; read on every stroke, as it changes without re-rendering. */
      getSize: () => number;
    }
  | { type: "area"; mode: FogMode; snap: GridSnap | null }
  | {
      type: "token";
      color: string;
      /** Token radius in image pixels; read on every placement. */
      getRadius: () => number;
      onPlace: (position: Vector2D) => void;
    };

export type ToolContext = {
  fog: FogLayer;
  /** Called once an edit is complete. */
  onFogEdited: () => void;
};

/** Handles pointer input in image coordinates. */
export interface ToolController {
  /** Whether dragging is used by the tool instead of panning the map. */
  readonly capturesDrag: boolean;
  pointerDown(point: Vector2D): void;
  pointerMove(point: Vector2D): void;
  /** @param isTap whether the pointer was released quickly without moving */
  pointerUp(point: Vector2D, isTap: boolean): void;
  cancel(): void;
  /**
   * @param pointer pointer position, `null` if outside the map
   * @param pixelSize size of a screen pixel in image coordinates
   */
  drawPreview(
    graphics: Graphics,
    pointer: Vector2D | null,
    pixelSize: number,
  ): void;
}

const PREVIEW_COLOR = 0xff0000;
const SNAP_COLOR = 0x00ffff;

class PanController implements ToolController {
  readonly capturesDrag = false;
  pointerDown() {}
  pointerMove() {}
  pointerUp() {}
  cancel() {}
  drawPreview() {}
}

class BrushController implements ToolController {
  readonly capturesDrag = true;
  private lastPoint: Vector2D | null = null;

  constructor(
    private tool: Extract<EngineTool, { type: "brush" }>,
    private context: ToolContext,
  ) {}

  pointerDown(point: Vector2D) {
    if (!this.context.fog.isReady) {
      return;
    }
    this.lastPoint = this.context.fog.imageToFog(point);
    this.context.fog.apply([
      {
        type: "dot",
        mode: this.tool.mode,
        shape: this.tool.shape,
        size: this.tool.getSize(),
        at: this.lastPoint,
      },
    ]);
  }

  pointerMove(point: Vector2D) {
    if (!this.lastPoint) {
      return;
    }
    const to = this.context.fog.imageToFog(point);
    this.context.fog.apply([
      {
        type: "line",
        mode: this.tool.mode,
        shape: this.tool.shape,
        size: this.tool.getSize(),
        from: this.lastPoint,
        to,
      },
    ]);
    this.lastPoint = to;
  }

  pointerUp() {
    if (!this.lastPoint) {
      return;
    }
    this.lastPoint = null;
    this.context.onFogEdited();
  }

  cancel() {
    this.pointerUp();
  }

  drawPreview(graphics: Graphics, pointer: Vector2D | null, pixelSize: number) {
    if (!pointer) {
      return;
    }
    const size = this.tool.getSize() / this.context.fog.scale;
    if (this.tool.shape === BrushShape.circle) {
      graphics.circle(pointer[0], pointer[1], size / 2);
    } else {
      graphics.rect(pointer[0] - size / 2, pointer[1] - size / 2, size, size);
    }
    graphics.stroke({ width: pixelSize, color: PREVIEW_COLOR });
  }
}

const snapToGrid = (point: Vector2D, grid: GridSnap): Vector2D => [
  grid.offsetX +
    Math.round((point[0] - grid.offsetX) / grid.columnWidth) * grid.columnWidth,
  grid.offsetY +
    Math.round((point[1] - grid.offsetY) / grid.columnHeight) *
      grid.columnHeight,
];

const rectangleBetween = (
  graphics: Graphics,
  [x1, y1]: Vector2D,
  [x2, y2]: Vector2D,
) =>
  graphics.rect(
    Math.min(x1, x2),
    Math.min(y1, y2),
    Math.abs(x2 - x1),
    Math.abs(y2 - y1),
  );

class AreaController implements ToolController {
  readonly capturesDrag = true;
  private start: Vector2D | null = null;

  constructor(
    private tool: Extract<EngineTool, { type: "area" }>,
    private context: ToolContext,
  ) {}

  pointerDown(point: Vector2D) {
    if (this.context.fog.isReady) {
      this.start = point;
    }
  }

  pointerMove() {}

  pointerUp(point: Vector2D) {
    if (!this.start) {
      return;
    }
    const [from, to] = this.corners(this.start, point);
    this.start = null;
    this.context.fog.apply([
      {
        type: "rectangle",
        mode: this.tool.mode,
        from: this.context.fog.imageToFog(from),
        to: this.context.fog.imageToFog(to),
      },
    ]);
    this.context.onFogEdited();
  }

  cancel() {
    this.start = null;
  }

  drawPreview(graphics: Graphics, pointer: Vector2D | null, pixelSize: number) {
    if (!pointer) {
      return;
    }
    if (!this.start) {
      const length = 10 * pixelSize;
      graphics
        .moveTo(pointer[0] - length, pointer[1])
        .lineTo(pointer[0] + length, pointer[1])
        .moveTo(pointer[0], pointer[1] - length)
        .lineTo(pointer[0], pointer[1] + length)
        .stroke({ width: pixelSize, color: PREVIEW_COLOR });
      return;
    }
    if (this.tool.snap) {
      const [from, to] = this.corners(this.start, pointer);
      rectangleBetween(graphics, from, to).fill({
        color: SNAP_COLOR,
        alpha: 0.5,
      });
    }
    rectangleBetween(graphics, this.start, pointer).stroke({
      width: pixelSize,
      color: PREVIEW_COLOR,
    });
  }

  private corners(from: Vector2D, to: Vector2D): [Vector2D, Vector2D] {
    const snap = this.tool.snap;
    return snap ? [snapToGrid(from, snap), snapToGrid(to, snap)] : [from, to];
  }
}

class TokenController implements ToolController {
  readonly capturesDrag = false;

  constructor(private tool: Extract<EngineTool, { type: "token" }>) {}

  pointerDown() {}
  pointerMove() {}

  pointerUp(point: Vector2D, isTap: boolean) {
    if (isTap) {
      this.tool.onPlace(point);
    }
  }

  cancel() {}

  drawPreview(graphics: Graphics, pointer: Vector2D | null) {
    if (!pointer) {
      return;
    }
    const radius = this.tool.getRadius();
    graphics
      .circle(pointer[0], pointer[1], radius * 0.975)
      .stroke({ width: radius * 0.05, color: this.tool.color });
  }
}

export const createToolController = (
  tool: EngineTool,
  context: ToolContext,
): ToolController => {
  switch (tool.type) {
    case "pan":
      return new PanController();
    case "brush":
      return new BrushController(tool, context);
    case "area":
      return new AreaController(tool, context);
    case "token":
      return new TokenController(tool);
  }
};
