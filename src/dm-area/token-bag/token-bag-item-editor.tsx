import * as React from "react";
import {
  graphql,
  useFragment,
  useLazyLoadQuery,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/number-input";
import { ColorPickerInput } from "../../color-picker-input";
import { ErrorBoundary } from "../../error-boundary";
import { useQueryReference } from "../../relay-utilities";
import { NoteReferenceField } from "../../note-reference-field";
import { TokenImagePicker } from "../../token-image-picker";
import { useConfirmationDialog } from "../../hooks/use-confirmation-dialog";
import { useRequiredContext } from "../../hooks/use-required-context";
import { TokenStampContext } from "../../map-tools/token-stamp";
import { useCompendiumEdition } from "../../compendium/compendium-edition";
import {
  getSizeInCells,
  useCreateMonsterTokenImage,
  useSelectMonsterDialog,
} from "../../compendium/link-monster";
import { useStatBlockWindowActions } from "../../compendium/stat-block-windows";
import {
  TokenBagContext,
  type TokenBagItemKind,
  type TokenBagItemValues,
} from "./token-bag-context";
import { TokenBagItemAvatar } from "./token-bag-window";
import type { tokenBagItemEditorQuery } from "./__generated__/tokenBagItemEditorQuery.graphql";
import type { tokenBagItemEditor_TokenBagItemFragment$key } from "./__generated__/tokenBagItemEditor_TokenBagItemFragment.graphql";
import type { tokenBagItemEditorImageQuery } from "./__generated__/tokenBagItemEditorImageQuery.graphql";
import type { tokenBagItemEditorCreateMutation } from "./__generated__/tokenBagItemEditorCreateMutation.graphql";
import type { tokenBagItemEditorUpdateMutation } from "./__generated__/tokenBagItemEditorUpdateMutation.graphql";
import type { tokenBagItemEditorDeleteMutation } from "./__generated__/tokenBagItemEditorDeleteMutation.graphql";
import type { tokenBagItemEditorMonsterQuery } from "./__generated__/tokenBagItemEditorMonsterQuery.graphql";

type FormValues = TokenBagItemValues;

const TokenBagItemQuery = graphql`
  query tokenBagItemEditorQuery($id: ID!) {
    node(id: $id) {
      ...tokenBagItemEditor_TokenBagItemFragment @alias(as: "tokenBagItem")
    }
  }
`;

const TokenImageQuery = graphql`
  query tokenBagItemEditorImageQuery($id: ID!) {
    node(id: $id) {
      ... on TokenImage {
        url
      }
    }
  }
`;

const MonsterQuery = graphql`
  query tokenBagItemEditorMonsterQuery(
    $uid: String!
    $edition: CompendiumEdition
  ) {
    compendiumMonster(uid: $uid, edition: $edition) {
      id
      name
    }
  }
`;

const TokenBagItemFragment = graphql`
  fragment tokenBagItemEditor_TokenBagItemFragment on TokenBagItem {
    id
    kind
    title
    label
    color
    sizeInCells
    tokenImage {
      id
      url
    }
    notes
    referenceId
    monsterId
    isVisibleForPlayers
    isMovableByPlayers
    isLocked
    numberCopies
    placements {
      mapId
      tokenId
    }
  }
`;

const TokenBagItemCreateMutation = graphql`
  mutation tokenBagItemEditorCreateMutation($input: TokenBagItemCreateInput!) {
    tokenBagItemCreate(input: $input) {
      tokenBagItem {
        ...tokenBagItemEditor_TokenBagItemFragment
      }
    }
  }
`;

const TokenBagItemUpdateMutation = graphql`
  mutation tokenBagItemEditorUpdateMutation($input: TokenBagItemUpdateInput!) {
    tokenBagItemUpdate(input: $input) {
      tokenBagItem {
        ...tokenBagItemEditor_TokenBagItemFragment
      }
    }
  }
`;

const TokenBagItemDeleteMutation = graphql`
  mutation tokenBagItemEditorDeleteMutation($input: TokenBagItemDeleteInput!) {
    tokenBagItemDelete(input: $input)
  }
`;

const sizeFactors = [0.5, 1, 2, 3, 4];

const createDefaultValues = (kind: TokenBagItemKind): FormValues => ({
  title: "",
  label: "",
  color: "rgba(220, 38, 38, 1)",
  sizeInCells: 1,
  tokenImageId: null,
  notes: "",
  referenceId: null,
  monsterId: null,
  isVisibleForPlayers: false,
  isMovableByPlayers: false,
  isLocked: false,
  numberCopies: kind === "TEMPLATE",
});

/** Creates or edits a Token Bag item, as requested through the Token Bag context. */
export const TokenBagItemEditorDialog = (): React.ReactElement | null => {
  const { editor, setEditor } = useRequiredContext(TokenBagContext);
  const [queryReference] = useQueryReference<tokenBagItemEditorQuery>(
    TokenBagItemQuery,
    editor?.type === "edit" ? { id: editor.id } : null,
  );
  if (editor === null) {
    return null;
  }
  const close = () => setEditor(null);

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <ErrorBoundary
          fallback={
            <p className="text-sm text-destructive">
              Could not load the token.
            </p>
          }
        >
          <React.Suspense fallback={<div className="h-96" />}>
            {editor.type === "edit" ? (
              queryReference ? (
                <EditTokenBagItem
                  key={queryReference.variables.id}
                  queryReference={queryReference}
                  close={close}
                />
              ) : (
                <div className="h-96" />
              )
            ) : (
              <CreateTokenBagItem
                kind={editor.kind}
                initialValues={editor.initialValues}
                close={close}
              />
            )}
          </React.Suspense>
        </ErrorBoundary>
      </DialogContent>
    </Dialog>
  );
};

const CreateTokenBagItem = (props: {
  kind: TokenBagItemKind;
  initialValues?: Partial<FormValues>;
  close: () => void;
}) => {
  const [create, isInFlight] = useMutation<tokenBagItemEditorCreateMutation>(
    TokenBagItemCreateMutation,
  );
  return (
    <TokenBagItemForm
      kind={props.kind}
      initialValues={{
        ...createDefaultValues(props.kind),
        ...props.initialValues,
      }}
      placementCount={0}
      isSaving={isInFlight}
      onSave={(values) =>
        create({
          variables: { input: { kind: props.kind, props: values } },
          onCompleted: props.close,
        })
      }
    />
  );
};

const EditTokenBagItem = (props: {
  queryReference: PreloadedQuery<tokenBagItemEditorQuery>;
  close: () => void;
}) => {
  const { node } = usePreloadedQuery<tokenBagItemEditorQuery>(
    TokenBagItemQuery,
    props.queryReference,
  );
  const item = useFragment<tokenBagItemEditor_TokenBagItemFragment$key>(
    TokenBagItemFragment,
    node?.tokenBagItem ?? null,
  );
  const { stamp, setStamp } = useRequiredContext(TokenStampContext);
  const [update, isUpdating] = useMutation<tokenBagItemEditorUpdateMutation>(
    TokenBagItemUpdateMutation,
  );
  const [deleteItem] = useMutation<tokenBagItemEditorDeleteMutation>(
    TokenBagItemDeleteMutation,
  );
  const [confirmationNode, showConfirmation] = useConfirmationDialog();

  if (!item) {
    return <p className="text-sm text-muted-foreground">Token not found.</p>;
  }
  const { id } = item;
  const kind = item.kind === "UNIQUE" ? "UNIQUE" : "TEMPLATE";

  return (
    <>
      <TokenBagItemForm
        kind={kind}
        initialValues={{
          title: item.title,
          label: item.label,
          color: item.color,
          sizeInCells: item.sizeInCells,
          tokenImageId: item.tokenImage?.id ?? null,
          notes: item.notes,
          referenceId: item.referenceId ?? null,
          monsterId: item.monsterId ?? null,
          isVisibleForPlayers: item.isVisibleForPlayers,
          isMovableByPlayers: item.isMovableByPlayers,
          isLocked: item.isLocked,
          numberCopies: item.numberCopies,
        }}
        placementCount={
          new Set(item.placements.map((placement) => placement.mapId)).size
        }
        isSaving={isUpdating}
        onSave={(values) =>
          update({
            variables: { input: { id, props: values } },
            onCompleted: props.close,
          })
        }
        onDelete={() =>
          showConfirmation({
            header: `Delete ${item.title}?`,
            body: "Tokens taken out of the bag stay on their maps, but are no longer linked to it.",
            confirmButtonText: "Delete",
            onConfirm: () => {
              if (stamp?.bagItemId === id) {
                setStamp(null);
              }
              deleteItem({
                variables: { input: { id } },
                onCompleted: props.close,
              });
            },
          })
        }
      />
      {confirmationNode}
    </>
  );
};

const TokenBagItemForm = (props: {
  kind: TokenBagItemKind;
  initialValues: FormValues;
  /** The number of maps the item is on. */
  placementCount: number;
  isSaving: boolean;
  onSave: (values: FormValues) => void;
  onDelete?: () => void;
}) => {
  const [values, setValues] = React.useState(props.initialValues);
  const change = (changes: Partial<FormValues>) =>
    setValues((values) => ({ ...values, ...changes }));
  const idPrefix = React.useId();
  const isUnique = props.kind === "UNIQUE";
  const isNew = props.onDelete === undefined;
  const kindName = isUnique ? "Unique Token" : "Template";

  return (
    <form
      // The size may be measured from a map token, so it need not be a multiple of the input's step.
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        props.onSave({ ...values, title: values.title.trim() || "Untitled" });
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {isNew ? `New ${kindName}` : `Edit ${kindName}`}
        </DialogTitle>
        <DialogDescription>
          {isUnique
            ? props.placementCount
              ? `Name, label, color, image, notes and stat block are shared by this token on ${props.placementCount === 1 ? "1 map" : `${props.placementCount} maps`}. Position, size, visibility and locks are set per map.`
              : "Name, label, color, image, notes and stat block are shared by this token on every map it is placed on."
            : "Each stamped copy starts with these properties and can then be changed on its own."}
        </DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-3">
        <ErrorBoundary fallback={null}>
          <React.Suspense
            fallback={
              <TokenBagItemAvatar
                label={values.label}
                color={values.color}
                imageUrl={null}
              />
            }
          >
            <AvatarPreview
              label={values.label}
              color={values.color}
              tokenImageId={values.tokenImageId}
            />
          </React.Suspense>
        </ErrorBoundary>
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-title`}>Name in the bag</Label>
          <Input
            id={`${idPrefix}-title`}
            autoFocus
            value={values.title}
            placeholder={isUnique ? "e.g. Strahd" : "e.g. Goblin"}
            onChange={(ev) => change({ title: ev.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-[8rem_1fr] items-center gap-x-3 gap-y-3 text-sm">
        <Label htmlFor={`${idPrefix}-label`} className="font-normal">
          Title on the map
        </Label>
        <Input
          id={`${idPrefix}-label`}
          className="h-8"
          value={values.label}
          onChange={(ev) => change({ label: ev.target.value })}
        />
        {isUnique ? null : (
          <>
            <Label htmlFor={`${idPrefix}-number`} className="font-normal">
              Number copies
            </Label>
            <div className="flex items-center gap-2">
              <Switch
                id={`${idPrefix}-number`}
                checked={values.numberCopies}
                onCheckedChange={(numberCopies) => change({ numberCopies })}
              />
              <span className="text-xs text-muted-foreground">
                {`${values.label || "Title"} 1, ${values.label || "Title"} 2, …`}
              </span>
            </div>
          </>
        )}
        <Label htmlFor={`${idPrefix}-color`} className="font-normal">
          Color
        </Label>
        <ColorPickerInput
          id={`${idPrefix}-color`}
          color={values.color}
          onChange={(color) => change({ color })}
        />
        <Label htmlFor={`${idPrefix}-size`} className="font-normal">
          Size in grid cells
        </Label>
        <div className="flex gap-1">
          <NumberInput
            id={`${idPrefix}-size`}
            className="h-8 w-20"
            min={0.1}
            step={0.25}
            value={values.sizeInCells}
            onValueChange={(sizeInCells) => {
              if (sizeInCells > 0) {
                change({ sizeInCells });
              }
            }}
          />
          {sizeFactors.map((factor) => (
            <Button
              key={factor}
              type="button"
              size="xs"
              variant={values.sizeInCells === factor ? "secondary" : "outline"}
              className="h-8 flex-1 px-0"
              onClick={() => change({ sizeInCells: factor })}
            >
              {factor}
            </Button>
          ))}
        </div>
        <span className="font-normal">Image</span>
        <TokenImagePicker
          value={values.tokenImageId}
          onChange={(tokenImageId) => change({ tokenImageId })}
        />
        <span className="font-normal">Note</span>
        <NoteReferenceField
          value={values.referenceId}
          onChange={(referenceId) => change({ referenceId })}
        />
        <span className="font-normal">Stat block</span>
        <MonsterField
          monsterId={values.monsterId}
          label={values.label}
          onChange={change}
        />
        <Label htmlFor={`${idPrefix}-visible`} className="font-normal">
          Visible to players
        </Label>
        <Switch
          id={`${idPrefix}-visible`}
          checked={values.isVisibleForPlayers}
          onCheckedChange={(isVisibleForPlayers) =>
            change({ isVisibleForPlayers })
          }
        />
        <Label htmlFor={`${idPrefix}-movable`} className="font-normal">
          Movable by players
        </Label>
        <Switch
          id={`${idPrefix}-movable`}
          checked={values.isMovableByPlayers}
          onCheckedChange={(isMovableByPlayers) =>
            change({ isMovableByPlayers })
          }
        />
        <Label htmlFor={`${idPrefix}-locked`} className="font-normal">
          Position locked
        </Label>
        <Switch
          id={`${idPrefix}-locked`}
          checked={values.isLocked}
          onCheckedChange={(isLocked) => change({ isLocked })}
        />
      </div>
      {isUnique ? (
        <p className="-mt-2 text-xs text-muted-foreground">
          Size, visibility and locks apply when the token is placed on a map.
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-notes`}>DM notes</Label>
        <Textarea
          id={`${idPrefix}-notes`}
          className="max-h-40 min-h-16"
          placeholder="Only visible to you, e.g. HP 12/20"
          value={values.notes}
          onChange={(ev) => change({ notes: ev.target.value })}
        />
      </div>

      <DialogFooter className="sm:justify-between">
        {props.onDelete ? (
          <Button type="button" variant="destructive" onClick={props.onDelete}>
            Delete
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={props.isSaving}>
          {isNew ? "Add to Token Bag" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
};

/** Links a compendium monster; linking can also take over its name, size and token art. */
const MonsterField = (props: {
  monsterId: string | null;
  label: string;
  onChange: (changes: Partial<FormValues>) => void;
}) => {
  const windowActions = useStatBlockWindowActions();
  const [selectMonsterDialog, showSelectMonsterDialog] =
    useSelectMonsterDialog();
  const createTokenImage = useCreateMonsterTokenImage();
  const showDialog = () =>
    showSelectMonsterDialog(1, props.label.trim(), async (monster, options) => {
      const changes: Partial<FormValues> = { monsterId: monster.uid };
      if (options.setLabel) {
        changes.label = monster.name;
      }
      const sizeInCells = options.setSize ? getSizeInCells(monster.size) : null;
      if (sizeInCells !== null) {
        changes.sizeInCells = sizeInCells;
      }
      const tokenImageId = options.setImage
        ? await createTokenImage(monster)
        : null;
      if (tokenImageId !== null) {
        changes.tokenImageId = tokenImageId;
      }
      props.onChange(changes);
    });
  const monsterId = props.monsterId;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {monsterId ? (
        <>
          <span className="mr-1 min-w-0 truncate">
            <ErrorBoundary fallback={monsterId}>
              <React.Suspense fallback={monsterId}>
                <MonsterName uid={monsterId} />
              </React.Suspense>
            </ErrorBoundary>
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => windowActions.open(monsterId)}
          >
            Open
          </Button>
        </>
      ) : null}
      <Button type="button" size="xs" variant="outline" onClick={showDialog}>
        {monsterId ? "Change" : "Link"}
      </Button>
      {monsterId ? (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => props.onChange({ monsterId: null })}
        >
          Remove
        </Button>
      ) : null}
      {selectMonsterDialog}
    </div>
  );
};

const MonsterName = (props: { uid: string }) => {
  const [edition] = useCompendiumEdition();
  const { compendiumMonster } =
    useLazyLoadQuery<tokenBagItemEditorMonsterQuery>(
      MonsterQuery,
      { uid: props.uid, edition },
      { fetchPolicy: "store-or-network" },
    );
  return <>{compendiumMonster?.name ?? "Not in the compendium"}</>;
};

const AvatarPreview = (props: {
  label: string;
  color: string;
  tokenImageId: string | null;
}) => {
  const data = useLazyLoadQuery<tokenBagItemEditorImageQuery>(
    TokenImageQuery,
    { id: props.tokenImageId ?? "" },
    { fetchPolicy: props.tokenImageId ? "store-or-network" : "store-only" },
  );
  return (
    <TokenBagItemAvatar
      label={props.label}
      color={props.color}
      imageUrl={(props.tokenImageId && data.node?.url) || null}
    />
  );
};
