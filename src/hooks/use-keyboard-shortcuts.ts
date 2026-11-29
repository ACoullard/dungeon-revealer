import * as React from "react";
import {
  matchesShortcut,
  Shortcut,
  shouldIgnoreShortcut,
} from "../keyboard-shortcuts";

export type ShortcutBinding = {
  shortcut: Shortcut;
  /** Return `false` to leave the event to the browser. */
  onPress: () => void | boolean;
  /** Whether holding the keys repeats the action. */
  repeat?: boolean;
};

/** Calls the first binding matching each key press, unless the user is typing or a modal is open. */
export const useKeyboardShortcuts = (
  bindings: ReadonlyArray<ShortcutBinding>,
  isEnabled = true,
) => {
  const bindingsRef = React.useRef(bindings);
  React.useEffect(() => {
    bindingsRef.current = bindings;
  });

  React.useEffect(() => {
    if (!isEnabled) {
      return;
    }
    const listener = (event: KeyboardEvent) => {
      if (shouldIgnoreShortcut(event)) {
        return;
      }
      const binding = bindingsRef.current.find((binding) =>
        matchesShortcut(event, binding.shortcut),
      );
      if (!binding) {
        return;
      }
      if ((!event.repeat || binding.repeat) && binding.onPress() === false) {
        return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isEnabled]);
};
