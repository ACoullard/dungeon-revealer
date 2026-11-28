import * as React from "react";

/** Reads a context that must be provided by an ancestor. */
export const useRequiredContext = <TValue>(
  context: React.Context<TValue | null>,
): TValue => {
  const value = React.useContext(context);
  if (value === null) {
    throw new Error(`${context.displayName ?? "A context"} is not provided.`);
  }
  return value;
};
