import type * as React from "react";
import { PopoverTrigger as ChakraPopoverTrigger } from "@chakra-ui/react";

// Chakra 1 types its trigger as React.FC, which no longer includes children with React 18 types.
export const PopoverTrigger =
  ChakraPopoverTrigger as React.FC<React.PropsWithChildren>;
