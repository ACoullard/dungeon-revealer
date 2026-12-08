import * as React from "react";
import { graphql } from "react-relay";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorBoundary } from "../error-boundary";
import { useAsyncMutation } from "../relay-utilities";
import {
  jsonPersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";
import { MonsterSearch, type SelectedMonster } from "./monster-search";
import { MonsterStatBlock } from "./monster-stat-block";
import { SIZE_CELLS } from "./monster-format";
import type { linkMonsterTokenImageCreateMutation } from "./__generated__/linkMonsterTokenImageCreateMutation.graphql";

const LinkOptionsModel = z.object({
  setLabel: z.boolean(),
  setImage: z.boolean(),
  setSize: z.boolean(),
});

export type LinkOptions = z.infer<typeof LinkOptionsModel>;

const linkOptionsModel = jsonPersistedStateModel(LinkOptionsModel, () => ({
  setLabel: true,
  setImage: true,
  setSize: true,
}));

const TokenImageCreateMutation = graphql`
  mutation linkMonsterTokenImageCreateMutation(
    $input: CompendiumMonsterTokenImageCreateInput!
  ) {
    compendiumMonsterTokenImageCreate(input: $input) {
      id
      title
      url
    }
  }
`;

export type MonsterLinkChanges = {
  monsterId: string;
  label?: string;
  radius?: number;
  tokenImageId?: string;
};

/** Diameter in grid cells of a creature size such as "M" or "S/M". */
export const getSizeInCells = (size: string | null | undefined) =>
  (size ? SIZE_CELLS[size.split("/")[0]] : undefined) ?? null;

/** Token radius matching the creature size, as the token menu's grid size buttons do. */
export const getRadiusForSize = (
  size: string | null | undefined,
  columnWidth: number,
): number | null => {
  const cells = getSizeInCells(size);
  return cells === null ? null : (columnWidth / 2) * cells * 0.9;
};

/** Downloads the token art of a monster as a token image; resolves to its id, or `null` without art or on failure. */
export const useCreateMonsterTokenImage = () => {
  const [createTokenImage] =
    useAsyncMutation<linkMonsterTokenImageCreateMutation>(
      TokenImageCreateMutation,
    );
  return React.useCallback(
    async (monster: SelectedMonster): Promise<string | null> => {
      if (!monster.tokenUrl) {
        return null;
      }
      try {
        const response = await createTokenImage({
          variables: { input: { monsterUid: monster.uid } },
        });
        return response.compendiumMonsterTokenImageCreate.id;
      } catch (error) {
        console.error(error);
        toast.error(`Could not download the token image of ${monster.name}.`);
        return null;
      }
    },
    [createTokenImage],
  );
};

/** Builds the token changes for linking a monster, downloading its token art when asked to. */
export const useMonsterLinkChanges = () => {
  const createTokenImage = useCreateMonsterTokenImage();
  return React.useCallback(
    async (
      monster: SelectedMonster,
      options: LinkOptions,
      columnWidth: number,
    ): Promise<MonsterLinkChanges> => {
      const changes: MonsterLinkChanges = { monsterId: monster.uid };
      if (options.setLabel) {
        changes.label = monster.name;
      }
      const radius = options.setSize
        ? getRadiusForSize(monster.size, columnWidth)
        : null;
      if (radius !== null) {
        changes.radius = radius;
      }
      const tokenImageId = options.setImage
        ? await createTokenImage(monster)
        : null;
      if (tokenImageId !== null) {
        changes.tokenImageId = tokenImageId;
      }
      return changes;
    },
    [createTokenImage],
  );
};

const OptionCheckbox = (props: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <div className="flex items-center gap-2">
    <Checkbox
      id={props.id}
      checked={props.checked}
      onCheckedChange={(checked) => props.onChange(checked === true)}
    />
    <Label htmlFor={props.id} className="font-normal">
      {props.label}
    </Label>
  </div>
);

const SelectMonsterDialog = (props: {
  tokenCount: number;
  initialSearch: string;
  onSelect: (monster: SelectedMonster, options: LinkOptions) => Promise<void>;
  onClose: () => void;
}) => {
  const [selected, setSelected] = React.useState<SelectedMonster | null>(null);
  const [options, setOptions] = usePersistedState(
    "compendium.linkOptions",
    linkOptionsModel,
  );
  const [isLinking, setIsLinking] = React.useState(false);
  const idPrefix = React.useId();

  const link = async (monster: SelectedMonster) => {
    setIsLinking(true);
    try {
      await props.onSelect(monster, options);
      props.onClose();
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="flex h-[80vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>
            Link Stat Block
            {props.tokenCount > 1 ? ` to ${props.tokenCount} tokens` : ""}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Pick a compendium monster to link to the selected tokens.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-80 shrink-0 flex-col border-r py-3">
            <MonsterSearch
              selectedUid={selected?.uid ?? null}
              onSelect={setSelected}
              onActivate={(monster) => void link(monster)}
              initialName={props.initialSearch}
              emptyMessage="No monsters found. Import compendium data in the Compendium dialog."
            />
          </div>
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-stat-block">
            {selected ? (
              <ErrorBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <MonsterStatBlock uid={selected.uid} />
                </React.Suspense>
              </ErrorBoundary>
            ) : (
              <div className="flex h-full items-center justify-center bg-background text-sm text-muted-foreground">
                Select a monster from the list.
              </div>
            )}
          </div>
        </div>
        <DialogFooter className="items-center border-t px-6 py-3 sm:justify-between">
          <div className="flex flex-wrap gap-4">
            <OptionCheckbox
              id={`${idPrefix}-label`}
              label="Use monster name as title"
              checked={options.setLabel}
              onChange={(setLabel) => setOptions({ ...options, setLabel })}
            />
            <OptionCheckbox
              id={`${idPrefix}-image`}
              label="Use token image"
              checked={options.setImage}
              onChange={(setImage) => setOptions({ ...options, setImage })}
            />
            <OptionCheckbox
              id={`${idPrefix}-size`}
              label="Size from creature size"
              checked={options.setSize}
              onChange={(setSize) => setOptions({ ...options, setSize })}
            />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={props.onClose}>
              Cancel
            </Button>
            <Button
              disabled={selected === null || isLinking}
              onClick={() => selected && void link(selected)}
            >
              Link
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Returns the dialog node to render and a function that opens it. */
export const useSelectMonsterDialog = () => {
  const [node, setNode] = React.useState<React.ReactNode>(null);
  const show = React.useCallback(
    (
      tokenCount: number,
      initialSearch: string,
      onSelect: (
        monster: SelectedMonster,
        options: LinkOptions,
      ) => Promise<void>,
    ) => {
      setNode(
        <SelectMonsterDialog
          tokenCount={tokenCount}
          initialSearch={initialSearch}
          onSelect={onSelect}
          onClose={() => setNode(null)}
        />,
      );
    },
    [],
  );
  return [node, show] as const;
};
