import { useRef } from "react";

// creates a ref that must be mutated but cannot be reassigned.
export const useStaticRef = <TRefType>(create: () => TRefType): TRefType => {
  const ref = useRef<TRefType | null>(null);
  if (!ref.current) {
    ref.current = create();
  }
  return ref.current;
};
