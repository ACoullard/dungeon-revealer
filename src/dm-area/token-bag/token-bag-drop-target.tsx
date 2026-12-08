import * as React from "react";
import type { MapControlInterface } from "../../map-engine/map-control";
import { useTokenSelectionActions } from "../../shared-token-state";
import { usePlaceTokenBagItem } from "./use-place-token-bag-item";

/** The drag data type of Token Bag items; the data is the item id. */
export const TOKEN_BAG_ITEM_DRAG_TYPE =
  "application/x-dungeon-revealer-bag-item";

const isTokenBagItemDrag = (ev: React.DragEvent) =>
  ev.dataTransfer.types.includes(TOKEN_BAG_ITEM_DRAG_TYPE);

/** Places Token Bag items dropped on its children at the drop position and selects them. */
export const TokenBagDropTarget = (props: {
  mapId: string;
  controlRef: React.RefObject<MapControlInterface | null>;
  children: React.ReactNode;
}): React.ReactElement => {
  const selection = useTokenSelectionActions();
  const place = usePlaceTokenBagItem();

  return (
    <div
      className="contents"
      onDragOver={(ev) => {
        if (isTokenBagItemDrag(ev)) {
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "copy";
        }
      }}
      onDrop={(ev) => {
        const control = props.controlRef.current;
        if (!isTokenBagItemDrag(ev) || !control) {
          return;
        }
        ev.preventDefault();
        const [x, y] = control.clientToImage([ev.clientX, ev.clientY]);
        place(
          {
            id: ev.dataTransfer.getData(TOKEN_BAG_ITEM_DRAG_TYPE),
            mapId: props.mapId,
            x,
            y,
          },
          (mapTokenId) => selection?.select(mapTokenId),
        );
      }}
    >
      {props.children}
    </div>
  );
};
