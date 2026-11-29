import * as React from "react";
import type { z } from "zod";

export type PersistedStateModel<T = unknown> = {
  encode: (input: T) => string;
  decode: (input: string | null) => T;
};

/** Stores the value as JSON; missing or invalid values fall back to the default. */
export const jsonPersistedStateModel = <T>(
  schema: z.ZodType<T>,
  createDefaultValue: () => T,
): PersistedStateModel<T> => ({
  encode: (value) => JSON.stringify(value),
  decode: (input) => {
    if (input === null) return createDefaultValue();
    let value: unknown;
    try {
      value = JSON.parse(input);
    } catch {
      return createDefaultValue();
    }
    const result = schema.safeParse(value);
    if (!result.success) {
      console.warn("Discarding invalid persisted state.", result.error.issues);
      return createDefaultValue();
    }
    return result.data;
  },
});

export const usePersistedState = <T = unknown>(
  name: string,
  model: PersistedStateModel<T>,
) => {
  const [value, setValue] = React.useState(() => {
    const rawValue = window.localStorage.getItem(name);
    return model.decode(rawValue);
  });

  const isFirstRunRef = React.useRef(true);
  React.useEffect(() => {
    if (isFirstRunRef.current === true) {
      isFirstRunRef.current = false;
      return;
    }
    window.localStorage.setItem(name, model.encode(value));
  }, [value]);

  return [value, setValue] as const;
};
