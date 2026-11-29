import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ariaKeyShortcuts,
  formatShortcut,
  Shortcut,
} from "./keyboard-shortcuts";

type Orientation = "horizontal" | "vertical";

/** Height of a horizontal toolbar, in pixels. */
export const TOOLBAR_THICKNESS = 60;
const VERTICAL_TOOLBAR_WIDTH = 68;

const OrientationContext = React.createContext<Orientation>("vertical");

export const Toolbar = ({
  orientation = "vertical",
  className,
  ...props
}: React.ComponentProps<"div"> & {
  orientation?: Orientation;
}): React.ReactElement => (
  <OrientationContext.Provider value={orientation}>
    <div
      role="toolbar"
      aria-orientation={orientation}
      className={cn(
        "pointer-events-auto flex gap-1 rounded-xl border bg-background p-1 shadow-lg",
        orientation === "vertical" ? "flex-col" : "flex-row",
        className,
      )}
      style={
        orientation === "vertical"
          ? { width: VERTICAL_TOOLBAR_WIDTH }
          : { height: TOOLBAR_THICKNESS }
      }
      {...props}
    />
  </OrientationContext.Provider>
);

export const ToolbarSeparator = (): React.ReactElement => {
  const orientation = React.useContext(OrientationContext);
  return (
    <div
      role="separator"
      aria-orientation={orientation === "vertical" ? "horizontal" : "vertical"}
      className={cn(
        "shrink-0 bg-border",
        orientation === "vertical" ? "mx-1 h-px" : "my-1 w-px",
      )}
    />
  );
};

const itemClassName =
  "flex min-w-0 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[10px] leading-none font-medium [&_svg]:size-5 [&_svg]:shrink-0";

const useItemSize = () =>
  React.useContext(OrientationContext) === "vertical"
    ? "h-12 w-full"
    : "h-full w-[72px]";

export type ToolbarButtonProps = React.ComponentProps<"button"> & {
  icon: React.ReactNode;
  label: string;
  /** Shown in a tooltip. */
  shortcut?: Shortcut;
};

/**
 * With `aria-pressed` the button is a tool toggle, highlighted while pressed.
 * Without it the button triggers an action.
 */
export const ToolbarButton = ({
  shortcut,
  ...props
}: ToolbarButtonProps): React.ReactElement => {
  const orientation = React.useContext(OrientationContext);
  if (!shortcut) {
    return <ToolbarButtonBase {...props} />;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ToolbarButtonBase
          aria-keyshortcuts={ariaKeyShortcuts(shortcut)}
          {...props}
        />
      </TooltipTrigger>
      <TooltipContent side={orientation === "vertical" ? "right" : "top"}>
        {props.label}{" "}
        <kbd className="ml-1 rounded bg-background/20 px-1.5 py-0.5 font-sans font-semibold">
          {formatShortcut(shortcut)}
        </kbd>
      </TooltipContent>
    </Tooltip>
  );
};

const ToolbarButtonBase = ({
  icon,
  label,
  className,
  ...props
}: Omit<ToolbarButtonProps, "shortcut">): React.ReactElement => (
  <button
    type="button"
    className={cn(
      itemClassName,
      useItemSize(),
      "outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
      props["aria-pressed"] === undefined
        ? "text-foreground hover:bg-accent hover:text-accent-foreground"
        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground",
      className,
    )}
    {...props}
  >
    {icon}
    <span className="max-w-full truncate">{label}</span>
  </button>
);

export const ToolbarStatus = ({
  icon,
  label,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  icon: React.ReactNode;
  label: string;
}): React.ReactElement => (
  <div
    role="status"
    className={cn(itemClassName, useItemSize(), className)}
    {...props}
  >
    {icon}
    <span className="max-w-full truncate">{label}</span>
  </div>
);

export const ToolbarLogo = ({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement => (
  <div
    className={cn(
      "flex aspect-square shrink-0 items-center justify-center rounded-lg bg-primary font-brand text-lg text-primary-foreground select-none",
      React.useContext(OrientationContext) === "vertical" ? "w-full" : "h-full",
      className,
    )}
    {...props}
  >
    <span className="translate-y-[15%]">DR</span>
  </div>
);

/** Repeats `onLongPress` while the button is held, after a short delay. */
export const ToolbarLongPressButton = ({
  onLongPress,
  ...props
}: ToolbarButtonProps & {
  onLongPress: () => () => void;
}): React.ReactElement => {
  const cancelRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => () => cancelRef.current?.(), []);

  const onPressStart = (ev: React.MouseEvent | React.TouchEvent) => {
    ev.stopPropagation();
    let release: (() => void) | null = null;
    const timeout = setTimeout(() => {
      release = onLongPress();
    }, 300);
    const cancel = () => {
      clearTimeout(timeout);
      release?.();
      window.removeEventListener("mouseup", cancel);
      window.removeEventListener("touchend", cancel);
      window.removeEventListener("touchcancel", cancel);
      cancelRef.current = null;
    };
    cancelRef.current = cancel;
    window.addEventListener("mouseup", cancel);
    window.addEventListener("touchend", cancel);
    window.addEventListener("touchcancel", cancel);
  };

  return (
    <ToolbarButton
      {...props}
      onMouseDown={onPressStart}
      onTouchStart={onPressStart}
    />
  );
};
