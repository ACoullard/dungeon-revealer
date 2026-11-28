import type { BrowserContext, Page } from "@playwright/test";

export const renderers = ["three", "pixi"] as const;
export type Renderer = (typeof renderers)[number];

/** Makes the pages of the target use the given map renderer. */
export const selectRenderer = (
  target: Page | BrowserContext,
  renderer: Renderer,
) =>
  target.addInitScript((renderer) => {
    window.localStorage.setItem("mapRenderer", renderer);
  }, renderer);
