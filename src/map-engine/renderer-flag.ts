export type MapRenderer = "three" | "pixi";

const STORAGE_KEY = "mapRenderer";

const isMapRenderer = (value: unknown): value is MapRenderer =>
  value === "three" || value === "pixi";

/** Chosen with `?renderer=pixi|three`, which is remembered. */
export const getMapRenderer = (): MapRenderer => {
  const parameter = new URLSearchParams(window.location.search).get("renderer");
  try {
    if (isMapRenderer(parameter)) {
      window.localStorage.setItem(STORAGE_KEY, parameter);
      return parameter;
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isMapRenderer(stored) ? stored : "three";
  } catch {
    return isMapRenderer(parameter) ? parameter : "three";
  }
};
