export const MIN_BRUSH_SIZE = 1;
export const MAX_BRUSH_SIZE = 300;

/** Step sizes up to each brush size, so small brushes change in finer steps. */
const steps: ReadonlyArray<readonly [upTo: number, step: number]> = [
  [10, 1],
  [50, 5],
  [100, 10],
  [Infinity, 25],
];

const stepAt = (size: number) => steps.find(([upTo]) => size < upTo)![1];

/** Moves to the next multiple of the step in the given direction. */
export const stepBrushSize = (size: number, direction: 1 | -1) => {
  let next: number;
  if (direction === 1) {
    const step = stepAt(size);
    next = (Math.floor(size / step) + 1) * step;
  } else {
    const step = stepAt(size - 1);
    next = (Math.ceil(size / step) - 1) * step;
  }
  return Math.min(MAX_BRUSH_SIZE, Math.max(MIN_BRUSH_SIZE, next));
};
