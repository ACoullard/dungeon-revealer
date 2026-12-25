import { describe, expect, it } from "vitest";
import { coverScale, fitAspect, Rect, Size } from "./display-view";

const area: Rect = { x: 100, y: 200, width: 1600, height: 900 };

/** The area a screen shows when centered on `area` at its cover scale. */
const shownArea = (area: Rect, screen: Size): Rect => {
  const scale = coverScale(area, screen);
  const width = screen.width / scale;
  const height = screen.height / scale;
  return {
    x: area.x + area.width / 2 - width / 2,
    y: area.y + area.height / 2 - height / 2,
    width,
    height,
  };
};

const expectRect = (actual: Rect, expected: Rect) => {
  expect(actual.x).toBeCloseTo(expected.x);
  expect(actual.y).toBeCloseTo(expected.y);
  expect(actual.width).toBeCloseTo(expected.width);
  expect(actual.height).toBeCloseTo(expected.height);
};

describe("fitAspect", () => {
  it("keeps the full height for a narrower aspect ratio", () => {
    expectRect(fitAspect(area, 1), { x: 450, y: 200, width: 900, height: 900 });
  });

  it("keeps the full width for a wider aspect ratio", () => {
    expectRect(fitAspect(area, 4), {
      x: 100,
      y: 450,
      width: 1600,
      height: 400,
    });
  });

  it("returns the area for its own aspect ratio", () => {
    expectRect(fitAspect(area, 16 / 9), area);
  });
});

describe("coverScale", () => {
  it("fills the screen with the constraining side of the area", () => {
    // A 1000×1000 screen shows 900×900 image pixels of the 1600×900 area.
    expect(coverScale(area, { width: 1000, height: 1000 })).toBeCloseTo(
      1000 / 900,
    );
    // A 2000×500 screen shows 1600×400 image pixels.
    expect(coverScale(area, { width: 2000, height: 500 })).toBeCloseTo(
      2000 / 1600,
    );
  });

  it("shows the outline drawn by fitAspect and never more than the area", () => {
    let seed = 42;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let index = 0; index < 1000; index++) {
      const area: Rect = {
        x: random() * 4000 - 1000,
        y: random() * 4000 - 1000,
        width: 1 + random() * 5000,
        height: 1 + random() * 5000,
      };
      const screen: Size = {
        width: 100 + random() * 4000,
        height: 100 + random() * 4000,
      };
      const shown = shownArea(area, screen);
      const tolerance = 1e-6 * Math.max(area.width, area.height);

      expectRect(shown, fitAspect(area, screen.width / screen.height));
      expect(shown.x).toBeGreaterThanOrEqual(area.x - tolerance);
      expect(shown.y).toBeGreaterThanOrEqual(area.y - tolerance);
      expect(shown.x + shown.width).toBeLessThanOrEqual(
        area.x + area.width + tolerance,
      );
      expect(shown.y + shown.height).toBeLessThanOrEqual(
        area.y + area.height + tolerance,
      );
      expect(
        Math.max(shown.width / area.width, shown.height / area.height),
      ).toBeCloseTo(1);
    }
  });
});
