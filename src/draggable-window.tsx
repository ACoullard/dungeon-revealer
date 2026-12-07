import * as React from "react";
import { animated, useSpring } from "@react-spring/web";
import { useDrag, useGesture } from "react-use-gesture";
import { X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { IconButton } from "@/components/icon-button";
import { cn } from "@/lib/utils";

const hasButtonParent = (el: any) => {
  let isButton = false;
  while (isButton === false && el) {
    isButton = el instanceof HTMLButtonElement;
    el = el?.parentNode ?? null;
  }

  return isButton;
};

export type SetWidthHandler = (f: (width: number) => number) => void;

export type WindowOption = {
  title: string;
  icon: React.ReactElement;
  onClick?: (ev: React.MouseEvent) => void;
  isDisabled?: boolean;
  /** Content of a popover that the option opens. */
  popover?: React.ReactNode;
};

const WindowOptionButton = (props: { option: WindowOption }) => {
  const { option } = props;
  const button = (
    <IconButton
      label={option.title}
      onClick={option.onClick}
      disabled={option.isDisabled}
    >
      {option.icon}
    </IconButton>
  );
  if (!option.popover) {
    return button;
  }
  return (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        {option.popover}
      </PopoverContent>
    </Popover>
  );
};

type WindowRect = { x: number; y: number; width: number; height: number };

const MIN_WIDTH = 300;
const MIN_BODY_HEIGHT = 100;

type Handle = {
  name: string;
  /** The edge each axis moves: -1 left/top, 1 right/bottom, 0 none. */
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
  className: string;
};

const resizeHandles: Handle[] = [
  {
    name: "top",
    x: 0,
    y: -1,
    className: "inset-x-2 -top-1 h-2 cursor-ns-resize",
  },
  {
    name: "bottom",
    x: 0,
    y: 1,
    className: "inset-x-2 -bottom-1 h-2 cursor-ns-resize",
  },
  {
    name: "left",
    x: -1,
    y: 0,
    className: "inset-y-2 -left-1 w-2 cursor-ew-resize",
  },
  {
    name: "right",
    x: 1,
    y: 0,
    className: "inset-y-2 -right-1 w-2 cursor-ew-resize",
  },
  {
    name: "top-left",
    x: -1,
    y: -1,
    className: "-top-1 -left-1 size-3 cursor-nwse-resize",
  },
  {
    name: "top-right",
    x: 1,
    y: -1,
    className: "-top-1 -right-1 size-3 cursor-nesw-resize",
  },
  {
    name: "bottom-left",
    x: -1,
    y: 1,
    className: "-bottom-1 -left-1 size-3 cursor-nesw-resize",
  },
  {
    name: "bottom-right",
    x: 1,
    y: 1,
    className: "-right-1 -bottom-1 size-3 cursor-nwse-resize",
  },
];

const resizeAxis = (
  start: number,
  size: number,
  movement: number,
  edge: -1 | 0 | 1,
  minSize: number,
) => {
  if (edge === 0) return [start, size];
  const nextSize = Math.max(size + edge * movement, minSize);
  return [edge === -1 ? start + size - nextSize : start, nextSize];
};

const ResizeHandle = (props: {
  handle: Handle;
  getRect: () => WindowRect;
  onResize: (rect: WindowRect, isDone: boolean) => void;
}) => {
  const { handle } = props;
  const bind = useDrag(
    ({ movement: [mx, my], memo = props.getRect(), last }) => {
      const [x, width] = resizeAxis(
        memo.x,
        memo.width,
        mx,
        handle.x,
        MIN_WIDTH,
      );
      const [y, height] = resizeAxis(
        memo.y,
        memo.height,
        my,
        handle.y,
        MIN_BODY_HEIGHT,
      );
      props.onResize({ x, y, width, height }, last);
      return memo;
    },
  );
  return (
    <div
      {...bind()}
      aria-hidden
      className={cn("absolute z-10 touch-none select-none", handle.className)}
    />
  );
};

export const DraggableWindow = ({
  headerContent,
  bodyContent,
  onKeyDown,
  onMouseDown,
  close,
  headerLeftContent = null,
  options = [],
  onDidResize,
  sideBarContent,
  setWidthRef,
  initialRect,
}: {
  headerContent: React.ReactNode;
  bodyContent: React.ReactNode;
  onKeyDown: React.ComponentProps<"div">["onKeyDown"];
  onMouseDown?: React.ComponentProps<"div">["onMouseDown"];
  close: () => void;
  headerLeftContent?: React.ReactNode;
  options?: WindowOption[];
  onDidResize?: () => void;
  sideBarContent?: React.ReactElement | null | undefined;
  setWidthRef?: React.MutableRefObject<SetWidthHandler | null>;
  /** Position and size when the window opens; defaults to a centered 500px window. */
  initialRect?: { x: number; y: number; width: number; height: number };
}): React.ReactElement => {
  const [props, api] = useSpring(
    () =>
      initialRect ?? {
        x: window.innerWidth / 2 - 500 / 2,
        y: window.innerHeight / 4,
        width: 500,
        height: window.innerHeight / 2,
      },
  );

  React.useEffect(() => {
    if (setWidthRef) {
      setWidthRef.current = (f) => {
        props.width.set(f(props.width.get()));
      };
    }
  });

  // In case the component un-mounts before the drag finished we need to remove the use-select-disabled class from body
  const onUnmountRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => onUnmountRef.current?.(), []);

  const windowHeaderRef = React.useRef<HTMLDivElement | null>(null);
  const titleId = React.useId();

  const bind = useGesture({
    onDrag: ({
      movement: [mx, my],
      memo = [props.x.get(), props.y.get()],
      event,
      cancel,
    }) => {
      // cancel dragging on buttons and inputs
      if (
        event.target instanceof HTMLInputElement ||
        hasButtonParent(event.target)
      ) {
        return cancel();
      }

      api.start({
        x: memo[0] + mx,
        y: memo[1] + my,
        immediate: true,
      });

      return memo;
    },
    onMouseDown: ({ event }) => {
      const headerElement = windowHeaderRef.current;
      // on desktop we want to disable user-select while dragging
      if (
        headerElement &&
        event.target instanceof Node &&
        (event.target === headerElement || headerElement.contains(event.target))
      ) {
        window.document.body.classList.add("user-select-disabled");
        const onUnmount = () => {
          window.document.body.classList.remove("user-select-disabled");
          window.removeEventListener("mouseup", onUnmount);
        };
        window.addEventListener("mouseup", onUnmount);
        onUnmountRef.current = onUnmount;
      }
    },
  });

  const resize = (rect: WindowRect, isDone: boolean) => {
    api.start({ ...rect, immediate: true });
    if (isDone) {
      onDidResize?.();
    }
  };
  const getRect = (): WindowRect => ({
    x: props.x.get(),
    y: props.y.get(),
    width: props.width.get(),
    height: props.height.get(),
  });

  return (
    <animated.div
      role="dialog"
      aria-labelledby={titleId}
      className={cn(
        "absolute top-0 left-0 z-40 rounded-lg border bg-background shadow-lg select-text",
        sideBarContent != null && "rounded-l-none",
      )}
      onKeyDown={onKeyDown}
      onMouseDown={onMouseDown}
      onContextMenu={(ev) => {
        ev.stopPropagation();
      }}
      style={{
        x: props.x,
        y: props.y,
        width: props.width,
      }}
    >
      <div
        {...bind()}
        ref={windowHeaderRef}
        className="flex h-12 cursor-grab items-center gap-1 border-b px-2"
      >
        {headerLeftContent ? (
          <div className="flex shrink-0 items-center">{headerLeftContent}</div>
        ) : null}
        <div
          id={titleId}
          className="mx-1 min-w-0 flex-1 truncate font-semibold"
        >
          {headerContent}
        </div>
        {options.map((option) => (
          <WindowOptionButton key={option.title} option={option} />
        ))}
        <IconButton label="Close" onClick={close}>
          <X />
        </IconButton>
      </div>
      <animated.div
        className="w-full overflow-hidden"
        style={{ height: props.height }}
      >
        {bodyContent}
      </animated.div>
      {resizeHandles.map((handle) => (
        <ResizeHandle
          key={handle.name}
          handle={handle}
          getRect={getRect}
          onResize={resize}
        />
      ))}
      {sideBarContent ? (
        <div className="absolute top-[-1px] bottom-[-1px] left-0 flex w-[250px] -translate-x-full flex-col rounded-l-lg border bg-background">
          {sideBarContent}
        </div>
      ) : null}
    </animated.div>
  );
};
