export type Rgb = [number, number, number];

/** Shifts the HSL lightness of an RGB color (channels 0 to 1) by `amount`, clamped. */
export const adjustLightness = ([r, g, b]: Rgb, amount: number): Rgb => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;
  if (max !== min) {
    const delta = max - min;
    saturation =
      lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === r) {
      hue = (g - b) / delta + (g < b ? 6 : 0);
    } else if (max === g) {
      hue = (b - r) / delta + 2;
    } else {
      hue = (r - g) / delta + 4;
    }
    hue /= 6;
  }

  const newLightness = Math.min(1, Math.max(0, lightness + amount));
  if (saturation === 0) {
    return [newLightness, newLightness, newLightness];
  }
  const q =
    newLightness < 0.5
      ? newLightness * (1 + saturation)
      : newLightness + saturation - newLightness * saturation;
  const p = 2 * newLightness - q;
  const channel = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)];
};
