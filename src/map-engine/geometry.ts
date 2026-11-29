import type { Vector2D } from "./fog-operations";

/** Whether a point lies in the rectangle spanned by two opposite corners, edges included. */
export const isInRectangle = (
  [x, y]: Vector2D,
  [x1, y1]: Vector2D,
  [x2, y2]: Vector2D,
) =>
  x >= Math.min(x1, x2) &&
  x <= Math.max(x1, x2) &&
  y >= Math.min(y1, y2) &&
  y <= Math.max(y1, y2);
