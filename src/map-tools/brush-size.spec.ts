import { describe, expect, it } from "vitest";
import { stepBrushSize } from "./brush-size";

const walk = (size: number, direction: 1 | -1, count: number) => {
  const sizes = [];
  for (let index = 0; index < count; index++) {
    size = stepBrushSize(size, direction);
    sizes.push(size);
  }
  return sizes;
};

describe("stepBrushSize", () => {
  it("grows in coarser steps for bigger brushes", () => {
    expect(walk(8, 1, 6)).toEqual([9, 10, 15, 20, 25, 30]);
    expect(walk(90, 1, 4)).toEqual([100, 125, 150, 175]);
  });

  it("shrinks through the same sizes", () => {
    expect(walk(125, -1, 4)).toEqual([100, 90, 80, 70]);
    expect(walk(15, -1, 3)).toEqual([10, 9, 8]);
  });

  it("snaps sizes between steps", () => {
    expect(stepBrushSize(47, 1)).toBe(50);
    expect(stepBrushSize(47, -1)).toBe(45);
  });

  it("clamps to the slider range", () => {
    expect(stepBrushSize(300, 1)).toBe(300);
    expect(stepBrushSize(290, 1)).toBe(300);
    expect(stepBrushSize(1, -1)).toBe(1);
  });
});
