import * as React from "react";
import { cn } from "@/lib/utils";

export const SelectableList = React.forwardRef<
  HTMLUListElement,
  React.ComponentProps<"ul">
>(({ className, ...props }, ref) => (
  <ul
    ref={ref}
    className={cn(
      "flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2",
      className,
    )}
    {...props}
  />
));
SelectableList.displayName = "SelectableList";

export const SelectableListItem = ({
  isActive,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  isActive?: boolean;
}): React.ReactElement => (
  <li>
    <button
      type="button"
      aria-current={isActive || undefined}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
        isActive && "bg-accent font-medium text-accent-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  </li>
);
