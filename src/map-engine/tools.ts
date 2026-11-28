import type { Graphics } from "pixi.js";
import { BrushShape, FogMode } from "../canvas-draw-utilities";
import type { FogLayer } from "./fog-layer";
import type { Vector2D } from "./fog-operations";

export type GridGeometry = {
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
  | { type: "area"; mode: FogMode; snap: GridGeometry | null }
  | {
      type: "token";
      color: string;
      /** Token radius in image pixels; read on every placement. */
      getRadius: () => number;
      onPlace: (position: Vector2D) => void;
    }
  | { type: "mark"; onMark: (position: Vector2D) => void }
  | {
      type: "grid";
      grid: GridGeometry;
      onChange: (grid: GridGeometry) => void;
    };

export type ToolContext = {
  fog: FogLayer;
  /** Called once an edit is complete. */
  onFogEdited: () => void;
  getImageSize: () => { width: number; height: number } | null;
};

/**
 * Who handles dragging: "pan" pans the map and gives the tool taps; "tool"
 * gives drags to the tool unless Alt is held; "alt" gives drags to the tool
 * only while Alt is held.
 */
export type DragMode = "pan" | "tool" | "alt";

/** Handles pointer input in image coordinates. */
export interface ToolController {
  readonly dragMode: DragMode;
  /** Applies new settings of the same tool type, keeping the current gesture. */
  update(tool: EngineTool): void;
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

type ToolOf<TType extends EngineTool["type"]> = Extract<
  EngineTool,
  { type: TType }
>;

const PREVIEW_COLOR = 0xff0000;
const SNAP_COLOR = 0x00ffff;

abstract class BaseController<
  TTool extends EngineTool,
> implements ToolController {
  abstract readonly dragMode: DragMode;

  constructor(
    protected tool: TTool,
    protected context: ToolContext,
  ) {}

  update(tool: EngineTool) {
    this.tool = tool as TTool;
  }

  pointerDown(_point: Vector2D) {}
  pointerMove(_point: Vector2D) {}
  pointerUp(_point: Vector2D, _isTap: boolean) {}
  cancel() {}
  drawPreview(
    _graphics: Graphics,
    _pointer: Vector2D | null,
    _pixelSize: number,
  ) {}
}

class PanController extends BaseController<ToolOf<"pan">> {
  readonly dragMode = "pan";
}

class BrushController extends BaseController<ToolOf<"brush">> {
  readonly dragMode = "tool";
  private lastPoint: Vector2D | null = null;

  override pointerDown(point: Vector2D) {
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

  override pointerMove(point: Vector2D) {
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

  override pointerUp() {
    if (!this.lastPoint) {
      return;
    }
    this.lastPoint = null;
    this.context.onFogEdited();
  }

  override cancel() {
    this.pointerUp();
  }

  override drawPreview(
    graphics: Graphics,
    pointer: Vector2D | null,
    pixelSize: number,
  ) {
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

const snapToGrid = (point: Vector2D, grid: GridGeometry): Vector2D => [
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

const drawCrosshair = (
  graphics: Graphics,
  [x, y]: Vector2D,
  pixelSize: number,
) => {
  const length = 10 * pixelSize;
  graphics
    .moveTo(x - length, y)
    .lineTo(x + length, y)
    .moveTo(x, y - length)
    .lineTo(x, y + length)
    .stroke({ width: pixelSize, color: PREVIEW_COLOR });
};

class AreaController extends BaseController<ToolOf<"area">> {
  readonly dragMode = "tool";
  private start: Vector2D | null = null;

  override pointerDown(point: Vector2D) {
    if (this.context.fog.isReady) {
      this.start = point;
    }
  }

  override pointerUp(point: Vector2D) {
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

  override cancel() {
    this.start = null;
  }

  override drawPreview(
    graphics: Graphics,
    pointer: Vector2D | null,
    pixelSize: number,
  ) {
    if (!pointer) {
      return;
    }
    if (!this.start) {
      drawCrosshair(graphics, pointer, pixelSize);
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

class TokenController extends BaseController<ToolOf<"token">> {
  readonly dragMode = "pan";

  override pointerUp(point: Vector2D, isTap: boolean) {
    if (isTap) {
      this.tool.onPlace(point);
    }
  }

  override drawPreview(graphics: Graphics, pointer: Vector2D | null) {
    if (!pointer) {
      return;
    }
    const radius = this.tool.getRadius();
    graphics
      .circle(pointer[0], pointer[1], radius * 0.975)
      .stroke({ width: radius * 0.05, color: this.tool.color });
  }
}

class MarkController extends BaseController<ToolOf<"mark">> {
  readonly dragMode = "pan";

  override pointerUp(point: Vector2D, isTap: boolean) {
    if (isTap) {
      this.tool.onMark(point);
    }
  }
}

/** Shows the grid being configured; dragging with Alt moves it. */
class GridController extends BaseController<ToolOf<"grid">> {
  readonly dragMode = "alt";
  private drag: { origin: Vector2D; grid: GridGeometry } | null = null;

  override update(tool: EngineTool) {
    const { grid } = this.tool;
    super.update(tool);
    // Updates from earlier moves would undo later ones.
    if (this.drag) {
      this.tool = { ...this.tool, grid };
    }
  }

  override pointerDown(point: Vector2D) {
    this.drag = { origin: point, grid: this.tool.grid };
  }

  override pointerMove(point: Vector2D) {
    if (!this.drag) {
      return;
    }
    const { origin, grid: startGrid } = this.drag;
    const grid = {
      ...startGrid,
      offsetX: startGrid.offsetX + Math.round(point[0] - origin[0]),
      offsetY: startGrid.offsetY + Math.round(point[1] - origin[1]),
    };
    this.tool = { ...this.tool, grid };
    this.tool.onChange(grid);
  }

  override pointerUp() {
    this.drag = null;
  }

  override cancel() {
    this.drag = null;
  }

  override drawPreview(
    graphics: Graphics,
    _pointer: Vector2D | null,
    pixelSize: number,
  ) {
    const size = this.context.getImageSize();
    const { offsetX, offsetY, columnWidth, columnHeight } = this.tool.grid;
    if (!size || columnWidth <= 0 || columnHeight <= 0) {
      return;
    }
    drawGridLines(graphics, this.tool.grid, size);
    graphics.stroke({ width: pixelSize, color: PREVIEW_COLOR });
    graphics
      .rect(offsetX, offsetY, columnWidth, columnHeight)
      .stroke({ width: pixelSize * 3, color: PREVIEW_COLOR });
  }
}

/** Adds the lines of a grid covering the map to the current path. */
export const drawGridLines = (
  graphics: Graphics,
  grid: GridGeometry,
  size: { width: number; height: number },
) => {
  const { columnWidth, columnHeight } = grid;
  const firstX =
    grid.offsetX - Math.floor(grid.offsetX / columnWidth) * columnWidth;
  const firstY =
    grid.offsetY - Math.floor(grid.offsetY / columnHeight) * columnHeight;
  for (let x = firstX; x <= size.width; x += columnWidth) {
    graphics.moveTo(x, 0).lineTo(x, size.height);
  }
  for (let y = firstY; y <= size.height; y += columnHeight) {
    graphics.moveTo(0, y).lineTo(size.width, y);
  }
};

const controllers: {
  [TType in EngineTool["type"]]: new (
    tool: ToolOf<TType>,
    context: ToolContext,
  ) => ToolController;
} = {
  pan: PanController,
  brush: BrushController,
  area: AreaController,
  token: TokenController,
  mark: MarkController,
  grid: GridController,
};

export const createToolController = (
  tool: EngineTool,
  context: ToolContext,
): ToolController =>
  new (
    controllers[tool.type] as new (
      tool: EngineTool,
      context: ToolContext,
    ) => ToolController
  )(tool, context);
