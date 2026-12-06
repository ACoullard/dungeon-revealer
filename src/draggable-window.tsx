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

  const dimensionDragBind = useDrag(
    ({ movement: [mx, my], down }) => {
      api.start({
        width: Math.max(mx, 300),
        height: my,
        immediate: true,
      });
      if (down === false) {
        onDidResize?.();
      }
    },
    {
      initial: () => [props.width.get(), props.height.get()],
    },
  );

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
      <button
        type="button"
        aria-label="Resize window"
        className="absolute right-0 bottom-0 size-4 cursor-nwse-resize"
        {...dimensionDragBind()}
      />
      {sideBarContent ? (
        <div className="absolute top-[-1px] bottom-[-1px] left-0 flex w-[250px] -translate-x-full flex-col rounded-l-lg border bg-background">
          {sideBarContent}
        </div>
      ) : null}
    </animated.div>
  );
};
