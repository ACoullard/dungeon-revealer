import { describe, expect, it } from "vitest";
import { isInRectangle } from "./geometry";

describe("isInRectangle", () => {
  it("accepts the corners in any order", () => {
    expect(isInRectangle([5, 5], [0, 0], [10, 10])).toBe(true);
    expect(isInRectangle([5, 5], [10, 10], [0, 0])).toBe(true);
    expect(isInRectangle([5, 5], [10, 0], [0, 10])).toBe(true);
  });

  it("includes the edges", () => {
    expect(isInRectangle([0, 5], [0, 0], [10, 10])).toBe(true);
    expect(isInRectangle([10, 10], [0, 0], [10, 10])).toBe(true);
  });

  it("rejects points outside on either axis", () => {
    expect(isInRectangle([11, 5], [0, 0], [10, 10])).toBe(false);
    expect(isInRectangle([5, -1], [0, 0], [10, 10])).toBe(false);
  });

  it("contains only its point when both corners coincide", () => {
    expect(isInRectangle([3, 4], [3, 4], [3, 4])).toBe(true);
    expect(isInRectangle([3, 5], [3, 4], [3, 4])).toBe(false);
  });
});
