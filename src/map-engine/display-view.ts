/** An area of the map in image pixels; `x` and `y` are its top-left corner. */
export type Rect = { x: number; y: number; width: number; height: number };

export type Size = { width: number; height: number };

/** The largest area with the aspect ratio (width / height) centered in `area`. */
export const fitAspect = (area: Rect, aspectRatio: number): Rect => {
  const width = Math.min(area.width, area.height * aspectRatio);
  const height = width / aspectRatio;
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
};

/**
 * The scale at which a screen centered on `area` is covered by it, so the
 * screen shows `fitAspect(area, screen aspect ratio)` and nothing outside `area`.
 */
export const coverScale = (area: Rect, screen: Size) =>
  Math.max(screen.width / area.width, screen.height / area.height);
