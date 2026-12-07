import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Marks a 2014-rules creature while the DM plays the 2024 rules. */
export const LegacyBadge = (props: {
  className?: string;
}): React.ReactElement => (
  <Badge
    variant="outline"
    title="Written for the 2014 rules"
    className={cn("px-1.5 py-0 text-[0.65rem]", props.className)}
  >
    Legacy
  </Badge>
);
