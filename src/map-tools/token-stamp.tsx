import * as React from "react";
import type { EngineTool } from "../map-engine/tools";
import { usePlaceTokenBagItem } from "../dm-area/token-bag/use-place-token-bag-item";

/** A Token Bag template armed for stamping copies onto the map. */
export type TokenStamp = {
  bagItemId: string;
  title: string;
  color: string;
  sizeInCells: number;
};

export type TokenStampContextValue = {
  stamp: TokenStamp | null;
  setStamp: (stamp: TokenStamp | null) => void;
};

/** Only provided in the DM area. */
export const TokenStampContext =
  React.createContext<TokenStampContextValue | null>(null);

// Keep in sync with `getCellRadius` in server/token-bag-lib.ts.
const DEFAULT_COLUMN_WIDTH = 150;
const CELL_FILL = 0.9;

export const getTokenRadius = (
  sizeInCells: number,
  columnWidth: number | null,
) => sizeInCells * ((columnWidth ?? DEFAULT_COLUMN_WIDTH) / 2) * CELL_FILL;

/** The engine tool that places a copy of the armed template on every tap, or `null` if none is armed. */
export const useTokenStampTool = (
  mapId: string,
  columnWidth: number | null,
): EngineTool | null => {
  const stamp = React.useContext(TokenStampContext)?.stamp ?? null;
  const place = usePlaceTokenBagItem();
  return React.useMemo(
    () =>
      stamp
        ? {
            type: "token",
            color: stamp.color,
            radius: getTokenRadius(stamp.sizeInCells, columnWidth),
            onPlace: ([x, y]) => place({ id: stamp.bagItemId, mapId, x, y }),
          }
        : null,
    [stamp, mapId, columnWidth, place],
  );
};
