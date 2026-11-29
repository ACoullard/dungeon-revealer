import { describe, expect, it } from "vitest";
import {
  ariaKeyShortcuts,
  formatShortcut,
  keyboardPanDirection,
  matchesShortcut,
  shortcuts,
} from "./keyboard-shortcuts";

const keyEvent = (
  key: string,
  modifiers: {
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    altGraph?: boolean;
  } = {},
) => ({
  key,
  ctrlKey: modifiers.ctrlKey ?? false,
  metaKey: modifiers.metaKey ?? false,
  altKey: modifiers.altKey ?? false,
  getModifierState: (key: string) =>
    key === "AltGraph" && (modifiers.altGraph ?? false),
});

describe("matchesShortcut", () => {
  it("matches letters case-insensitively without modifiers", () => {
    expect(matchesShortcut(keyEvent("b"), shortcuts.brushTool)).toBe(true);
    expect(matchesShortcut(keyEvent("B"), shortcuts.brushTool)).toBe(true);
    expect(
      matchesShortcut(keyEvent("b", { ctrlKey: true }), shortcuts.brushTool),
    ).toBe(false);
    expect(
      matchesShortcut(keyEvent("b", { altKey: true }), shortcuts.brushTool),
    ).toBe(false);
  });

  it("treats Ctrl and Cmd alike", () => {
    expect(
      matchesShortcut(keyEvent("c", { ctrlKey: true }), shortcuts.copyTokens),
    ).toBe(true);
    expect(
      matchesShortcut(keyEvent("c", { metaKey: true }), shortcuts.copyTokens),
    ).toBe(true);
    expect(matchesShortcut(keyEvent("c"), shortcuts.copyTokens)).toBe(false);
    expect(
      matchesShortcut(keyEvent("v", { ctrlKey: true }), shortcuts.moveTool),
    ).toBe(false);
  });

  it("accepts each listed key", () => {
    for (const key of ["=", "+"]) {
      expect(
        matchesShortcut(keyEvent(key, { ctrlKey: true }), shortcuts.zoomIn),
      ).toBe(true);
    }
    expect(matchesShortcut(keyEvent("Delete"), shortcuts.deleteTokens)).toBe(
      true,
    );
    expect(matchesShortcut(keyEvent("Backspace"), shortcuts.deleteTokens)).toBe(
      true,
    );
  });

  it("ignores the Ctrl and Alt reported for AltGr", () => {
    expect(
      matchesShortcut(
        keyEvent("]", { ctrlKey: true, altKey: true, altGraph: true }),
        shortcuts.increaseBrushSize,
      ),
    ).toBe(true);
  });
});

describe("keyboardPanDirection", () => {
  it("returns a unit vector", () => {
    expect(keyboardPanDirection([])).toEqual([0, 0]);
    expect(keyboardPanDirection(["KeyD"])).toEqual([1, 0]);
    expect(keyboardPanDirection(["ArrowUp"])).toEqual([0, -1]);
    const [x, y] = keyboardPanDirection(["KeyW", "KeyA"]);
    expect(x).toBeCloseTo(-Math.SQRT1_2);
    expect(y).toBeCloseTo(-Math.SQRT1_2);
  });

  it("cancels opposite keys and counts duplicates once", () => {
    expect(keyboardPanDirection(["KeyA", "KeyD"])).toEqual([0, 0]);
    expect(keyboardPanDirection(["KeyS", "ArrowDown"])).toEqual([0, 1]);
    expect(keyboardPanDirection(["KeyQ", "ShiftLeft"])).toEqual([0, 0]);
  });
});

describe("formatShortcut", () => {
  it("formats for the platform", () => {
    expect(formatShortcut(shortcuts.brushTool, false)).toBe("B");
    expect(formatShortcut(shortcuts.sendToPlayers, false)).toBe("Ctrl+S");
    expect(formatShortcut(shortcuts.sendToPlayers, true)).toBe("⌘S");
    expect(formatShortcut(shortcuts.zoomIn, false)).toBe("Ctrl++");
    expect(formatShortcut(shortcuts.deleteTokens, false)).toBe("Delete");
  });

  it("formats aria-keyshortcuts", () => {
    expect(ariaKeyShortcuts(shortcuts.brushTool, false)).toBe("B");
    expect(ariaKeyShortcuts(shortcuts.fitMap, false)).toBe("Control+0");
    expect(ariaKeyShortcuts(shortcuts.fitMap, true)).toBe("Meta+0");
  });
});
