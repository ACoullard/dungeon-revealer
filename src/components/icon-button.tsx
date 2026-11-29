import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** An icon-only button, labelled for assistive technology and with a tooltip. */
export const IconButton = ({
  label,
  size = "icon-sm",
  variant = "ghost",
  className,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string;
}): React.ReactElement => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button
        size={size}
        variant={variant}
        aria-label={label}
        className={cn(
          "aria-pressed:bg-accent aria-pressed:text-accent-foreground",
          className,
        )}
        {...props}
      />
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);
