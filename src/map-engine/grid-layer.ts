import { Graphics } from "pixi.js";
import { drawGridLines, GridGeometry } from "./tools";

export type GridSource = GridGeometry & { color: string };

/** Grid lines are as wide as two pixels of a map this long. */
const LINE_WIDTH_REFERENCE = 4096;

/** The map grid, drawn below the fog. */
export class GridLayer extends Graphics {
  setGrid(grid: GridSource | null, size: { width: number; height: number }) {
    this.clear();
    if (!grid || grid.columnWidth <= 0 || grid.columnHeight <= 0) {
      return;
    }
    drawGridLines(this, grid, size);
    this.stroke({
      width:
        2 *
        Math.max(1, Math.max(size.width, size.height) / LINE_WIDTH_REFERENCE),
      color: grid.color,
    });
  }
}
