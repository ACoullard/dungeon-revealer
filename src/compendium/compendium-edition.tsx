import * as React from "react";
import { z } from "zod";
import {
  jsonPersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";

const EditionModel = z.enum(["RULES_2014", "RULES_2024"]);

export type Edition = z.infer<typeof EditionModel>;

/** Narrows a GraphQL enum value, which may hold values added later. */
export const parseEdition = (
  value: string | null | undefined,
): Edition | null => {
  const result = EditionModel.safeParse(value);
  return result.success ? result.data : null;
};

export const EDITION_LABELS: Record<Edition, string> = {
  RULES_2014: "5e (2014)",
  RULES_2024: "5.5e (2024)",
};

const editionModel = jsonPersistedStateModel(
  EditionModel,
  (): Edition => "RULES_2024",
);

const CompendiumEditionContext = React.createContext<
  readonly [Edition, (edition: Edition) => void] | null
>(null);

/**
 * The rules edition the DM plays. The server only applies it when datasets
 * of both editions are imported.
 */
export const CompendiumEditionProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  const [edition, setEdition] = usePersistedState(
    "compendium.edition",
    editionModel,
  );
  const value = React.useMemo(
    () => [edition, setEdition] as const,
    [edition, setEdition],
  );
  return (
    <CompendiumEditionContext.Provider value={value}>
      {props.children}
    </CompendiumEditionContext.Provider>
  );
};

export const useCompendiumEdition = () => {
  const context = React.useContext(CompendiumEditionContext);
  if (!context) {
    throw new Error("CompendiumEditionProvider is missing.");
  }
  return context;
};
