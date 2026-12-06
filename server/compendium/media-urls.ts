import type { Entity } from "./creature";

/** Images referenced by 5etools data (`{type: "internal"}`) are served from here. */
export const FIVE_E_TOOLS_URL = "https://5e.tools";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const encodePath = (path: string) =>
  path.split("/").map(encodeURIComponent).join("/");

/** Resolves a 5etools media href (`{type: "internal", path}` or `{type: "external", url}`). */
export const getMediaUrl = (href: unknown): string | null => {
  if (!isRecord(href)) return null;
  if (href.type === "internal" && typeof href.path === "string") {
    return `${FIVE_E_TOOLS_URL}/img/${encodePath(href.path)}`;
  }
  if (href.type === "external" && typeof href.url === "string") {
    return href.url;
  }
  return null;
};

const toTokenName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/Æ/g, "AE")
    .replace(/æ/g, "ae")
    .replace(/"/g, "");

export const getTokenUrl = (monster: Entity): string | null => {
  const custom = getMediaUrl(monster.tokenHref);
  if (custom) return custom;
  if (monster.hasToken !== true || typeof monster.source !== "string") {
    return null;
  }
  return `${FIVE_E_TOOLS_URL}/img/${encodePath(
    `bestiary/tokens/${monster.source}/${toTokenName(monster.name)}.webp`,
  )}`;
};

/** The first artwork of the monster's fluff, if any. */
export const getFluffImageUrl = (fluff: Entity | null): string | null => {
  if (!fluff || !Array.isArray(fluff.images)) return null;
  for (const image of fluff.images) {
    const url = isRecord(image) ? getMediaUrl(image.href) : null;
    if (url) return url;
  }
  return null;
};
