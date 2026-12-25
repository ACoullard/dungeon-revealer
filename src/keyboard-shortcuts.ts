/**
 * Matches `KeyboardEvent.key`, case-insensitively. `mod` is Ctrl, or Cmd on
 * macOS. Shift is ignored, so symbols typed with Shift (`+`) match too.
 */
export type Shortcut = {
  key: string | ReadonlyArray<string>;
  mod?: boolean;
};

export const shortcuts = {
  moveTool: { key: "v" },
  brushTool: { key: "b" },
  areaTool: { key: "m" },
  markTool: { key: "p" },
  tokenTool: { key: "t" },
  toggleFogMode: { key: "x" },
  decreaseBrushSize: { key: "[" },
  increaseBrushSize: { key: "]" },
  copyTokens: { key: "c", mod: true },
  pasteTokens: { key: "v", mod: true },
  deleteTokens: { key: ["delete", "backspace"] },
  sendToPlayers: { key: "s", mod: true },
  showViewOnDisplays: { key: "g" },
  stopStamping: { key: "escape" },
  zoomIn: { key: ["=", "+"], mod: true },
  zoomOut: { key: ["-", "_"], mod: true },
  fitMap: { key: "0", mod: true },
} satisfies Record<string, Shortcut>;

/** `KeyboardEvent.code`s that pan the map while held, by physical position. */
const panDirections: Record<string, readonly [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export const isPanKey = (code: string) => code in panDirections;

/** Unit vector of the held pan keys, `[0, 0]` if they cancel out. */
export const keyboardPanDirection = (
  heldCodes: Iterable<string>,
): [number, number] => {
  const held = new Set(heldCodes);
  let x = 0;
  let y = 0;
  for (const code of held) {
    const direction = panDirections[code];
    if (direction) {
      x += direction[0];
      y += direction[1];
    }
  }
  // Arrow keys and WASD held for the same direction count once.
  x = Math.sign(x);
  y = Math.sign(y);
  const length = Math.hypot(x, y);
  return length === 0 ? [0, 0] : [x / length, y / length];
};

type ModifierState = Pick<
  KeyboardEvent,
  "ctrlKey" | "metaKey" | "altKey" | "getModifierState"
>;

/** Ignores the Ctrl and Alt that AltGr reports on Windows. */
const modifiers = (event: ModifierState) => {
  const isAltGraph = event.getModifierState("AltGraph");
  return {
    mod: event.metaKey || (event.ctrlKey && !isAltGraph),
    alt: event.altKey && !isAltGraph,
  };
};

export const hasModifier = (event: ModifierState) => {
  const { mod, alt } = modifiers(event);
  return mod || alt;
};

export const matchesShortcut = (
  event: Pick<KeyboardEvent, "key"> & ModifierState,
  shortcut: Shortcut,
) => {
  const keys = typeof shortcut.key === "string" ? [shortcut.key] : shortcut.key;
  const { mod, alt } = modifiers(event);
  return (
    keys.includes(event.key.toLowerCase()) &&
    mod === (shortcut.mod ?? false) &&
    !alt
  );
};

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.userAgent);

const primaryKey = (shortcut: Shortcut) =>
  typeof shortcut.key === "string" ? shortcut.key : shortcut.key[0];

const keyName = (key: string) =>
  key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1);

/** For tooltips, e.g. "Ctrl+S" or "⌘S". */
export const formatShortcut = (shortcut: Shortcut, mac = isMac) => {
  const key = primaryKey(shortcut);
  const label = key === "=" ? "+" : keyName(key);
  if (!shortcut.mod) {
    return label;
  }
  return mac ? `⌘${label}` : `Ctrl+${label}`;
};

/** The value of `aria-keyshortcuts`. */
export const ariaKeyShortcuts = (shortcut: Shortcut, mac = isMac) =>
  (shortcut.mod ? (mac ? "Meta+" : "Control+") : "") +
  keyName(primaryKey(shortcut));

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.closest(".monaco-editor") !== null);

const isModalDialogOpen = () =>
  document.querySelector(
    '[data-slot="dialog-overlay"], [data-slot="alert-dialog-overlay"]',
  ) !== null;

/**
 * Whether a global shortcut must leave the event alone: while typing, while a
 * modal dialog is open, or when a focused control already handled the key.
 */
export const shouldIgnoreShortcut = (event: KeyboardEvent) =>
  event.defaultPrevented ||
  isEditableTarget(event.target) ||
  isModalDialogOpen();
