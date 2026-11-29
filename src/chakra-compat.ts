import type * as React from "react";
import {
  PopoverTrigger as ChakraPopoverTrigger,
  theme,
} from "@chakra-ui/react";

// Chakra 1 types its trigger as React.FC, which no longer includes children with React 18 types.
export const PopoverTrigger =
  ChakraPopoverTrigger as React.FC<React.PropsWithChildren>;

// Tailwind's preflight and base layer style the document. Chakra's reset and global
// styles are unlayered, so they would override every Tailwind utility.
export const chakraTheme = {
  ...theme,
  styles: { ...theme.styles, global: {} },
};
