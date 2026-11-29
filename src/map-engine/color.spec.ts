import { describe, expect, it } from "vitest";
import { adjustLightness, Rgb } from "./color";

const toHex = (rgb: Rgb) =>
  "#" +
  rgb
    .map((channel) =>
      Math.round(channel * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

const fromHex = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16) / 255,
  parseInt(hex.slice(3, 5), 16) / 255,
  parseInt(hex.slice(5, 7), 16) / 255,
];

describe("adjustLightness", () => {
  it("shifts the HSL lightness", () => {
    expect(toHex(adjustLightness(fromHex("#2f855a"), 0.1))).toBe("#3cab74");
    expect(toHex(adjustLightness(fromHex("#2f855a"), -0.1))).toBe("#225f41");
  });

  it("keeps grays gray and clamps", () => {
    expect(toHex(adjustLightness(fromHex("#808080"), 0.1))).toBe("#9a9a9a");
    expect(toHex(adjustLightness(fromHex("#ffffff"), 0.1))).toBe("#ffffff");
    expect(toHex(adjustLightness(fromHex("#000000"), -0.1))).toBe("#000000");
  });
});
