import * as React from "react";
import { fetchQuery, graphql, useRelayEnvironment } from "react-relay";
import { toast } from "sonner";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useCompendiumEdition } from "../../compendium/compendium-edition";
import {
  getSizeInCells,
  useCreateMonsterTokenImage,
} from "../../compendium/link-monster";
import { TokenBagContext, type TokenBagItemValues } from "./token-bag-context";
import type { addToTokenBagMenuMonsterQuery } from "./__generated__/addToTokenBagMenuMonsterQuery.graphql";

const MonsterQuery = graphql`
  query addToTokenBagMenuMonsterQuery(
    $uid: String!
    $edition: CompendiumEdition
  ) {
    compendiumMonster(uid: $uid, edition: $edition) {
      id
      uid
      name
      size
      tokenUrl
    }
  }
`;

export type TokenBagTemplateSource =
  | { type: "monster"; uid: string }
  | { type: "note"; id: string; title: string };

/** Opens the editor for a new template made from a compendium monster or a note; `null` outside the DM area. */
export const useAddTemplateToTokenBag = () => {
  const context = React.useContext(TokenBagContext);
  const environment = useRelayEnvironment();
  const [edition] = useCompendiumEdition();
  const createTokenImage = useCreateMonsterTokenImage();
  const setEditor = context?.setEditor;

  const getInitialValues = React.useCallback(
    async (
      source: TokenBagTemplateSource,
    ): Promise<Partial<TokenBagItemValues> | null> => {
      if (source.type === "note") {
        return {
          title: source.title,
          label: source.title,
          referenceId: source.id,
        };
      }
      const data = await fetchQuery<addToTokenBagMenuMonsterQuery>(
        environment,
        MonsterQuery,
        { uid: source.uid, edition },
        { fetchPolicy: "store-or-network" },
      ).toPromise();
      const monster = data?.compendiumMonster;
      if (!monster) {
        toast.error("The monster is not in the compendium.");
        return null;
      }
      return {
        title: monster.name,
        label: monster.name,
        monsterId: monster.uid,
        sizeInCells: getSizeInCells(monster.size) ?? 1,
        tokenImageId: await createTokenImage(monster),
      };
    },
    [environment, edition, createTokenImage],
  );

  return React.useMemo(
    () =>
      setEditor
        ? async (source: TokenBagTemplateSource) => {
            const initialValues = await getInitialValues(source);
            if (initialValues) {
              setEditor({ type: "create", kind: "TEMPLATE", initialValues });
            }
          }
        : null,
    [setEditor, getInitialValues],
  );
};

/** Keeps the browser menu, e.g. for copying, when the right click is on selected text. */
const keepBrowserMenuOnSelection = (ev: React.MouseEvent<HTMLElement>) => {
  const selection = window.getSelection();
  if (
    selection &&
    !selection.isCollapsed &&
    ev.currentTarget.contains(selection.anchorNode)
  ) {
    ev.stopPropagation();
  }
};

/** Right clicking the child offers to add the source to the Token Bag as a template; only in the DM area. */
export const AddToTokenBagContextMenu = (props: {
  source: TokenBagTemplateSource;
  /** Shows the browser menu instead, e.g. while editing text. */
  disabled?: boolean;
  children: React.ReactElement;
}): React.ReactElement => {
  const addTemplate = useAddTemplateToTokenBag();
  if (addTemplate === null) {
    return props.children;
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger
        asChild
        disabled={props.disabled}
        onContextMenuCapture={keepBrowserMenuOnSelection}
      >
        {props.children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => void addTemplate(props.source)}>
          Add to Token Bag as Template
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};
