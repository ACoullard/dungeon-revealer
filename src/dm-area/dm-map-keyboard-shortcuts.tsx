import * as React from "react";
import { FogMode } from "../canvas-draw-utilities";
import { useRequiredContext } from "../hooks/use-required-context";
import {
  ShortcutBinding,
  useKeyboardShortcuts,
} from "../hooks/use-keyboard-shortcuts";
import { Shortcut, shortcuts } from "../keyboard-shortcuts";
import type { MapControlInterface } from "../map-engine/map-control";
import { BrushToolContext } from "../map-tools/brush-map-tool";
import { stepBrushSize } from "../map-tools/brush-size";
import type { MapTool } from "../map-tools/map-tool";
import { useMapTokenActions } from "../map-token-actions";
import { useSelectedItems } from "../shared-token-state";
import { mapTokenActions_MapFragment$key } from "../__generated__/mapTokenActions_MapFragment.graphql";

const hasTextSelection = () => {
  const selection = window.getSelection();
  return selection !== null && !selection.isCollapsed;
};

/** The DM's tool and token shortcuts. Map navigation is handled by the map engine. */
export const DmMapKeyboardShortcuts = (props: {
  map: mapTokenActions_MapFragment$key;
  tools: ReadonlyArray<{ tool: MapTool; shortcut: Shortcut }>;
  onSelectTool: (tool: MapTool) => void;
  /** `null` while no Token Bag template is armed. */
  onStopStamping: (() => void) | null;
  onSendToPlayers: () => void;
  /** `null` while the map is not live. */
  onShowViewOnDisplays: (() => void) | null;
  controlRef: React.RefObject<MapControlInterface | null>;
  isEnabled: boolean;
}): null => {
  const { setState: setBrushState } = useRequiredContext(BrushToolContext);
  const [selectedTokenIds, clearSelectedTokens] = useSelectedItems();
  const tokenActions = useMapTokenActions(props.map);

  const bindings: Array<ShortcutBinding> = [
    ...props.tools.map(({ tool, shortcut }) => ({
      shortcut,
      onPress: () => props.onSelectTool(tool),
    })),
    {
      shortcut: shortcuts.toggleFogMode,
      onPress: () =>
        setBrushState((state) => ({
          ...state,
          fogMode:
            state.fogMode === FogMode.clear ? FogMode.shroud : FogMode.clear,
        })),
    },
    {
      shortcut: shortcuts.decreaseBrushSize,
      repeat: true,
      onPress: () =>
        setBrushState((state) => ({
          ...state,
          brushSize: stepBrushSize(state.brushSize, -1),
        })),
    },
    {
      shortcut: shortcuts.increaseBrushSize,
      repeat: true,
      onPress: () =>
        setBrushState((state) => ({
          ...state,
          brushSize: stepBrushSize(state.brushSize, 1),
        })),
    },
    {
      shortcut: shortcuts.copyTokens,
      onPress: () => {
        if (selectedTokenIds.size === 0 || hasTextSelection()) {
          return false;
        }
        tokenActions.copy(selectedTokenIds);
      },
    },
    {
      shortcut: shortcuts.pasteTokens,
      onPress: () => {
        const control = props.controlRef.current;
        if (tokenActions.copiedTokenCount === 0 || !control) {
          return false;
        }
        const [x, y] = control.getPointerPosition() ?? control.getViewCenter();
        tokenActions.paste({ x, y });
      },
    },
    {
      shortcut: shortcuts.deleteTokens,
      onPress: () => {
        if (selectedTokenIds.size === 0) {
          return false;
        }
        clearSelectedTokens();
        tokenActions.remove(Array.from(selectedTokenIds));
      },
    },
    { shortcut: shortcuts.sendToPlayers, onPress: props.onSendToPlayers },
    {
      shortcut: shortcuts.showViewOnDisplays,
      onPress: () => {
        if (!props.onShowViewOnDisplays) {
          return false;
        }
        props.onShowViewOnDisplays();
      },
    },
    {
      shortcut: shortcuts.stopStamping,
      onPress: () => {
        if (!props.onStopStamping) {
          return false;
        }
        props.onStopStamping();
      },
    },
  ];
  useKeyboardShortcuts(bindings, props.isEnabled);

  return null;
};
