import * as React from "react";
import { animated, to } from "@react-spring/web";
import { ChevronDown, Copy } from "lucide-react";
import {
  graphql,
  useFragment,
  useLazyLoadQuery,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { ErrorBoundary } from "./error-boundary";
import { useQueryReference } from "./relay-utilities";
import create from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { IconButton } from "@/components/icon-button";
import { NumberInput } from "@/components/number-input";
import { cn } from "@/lib/utils";
import { ColorPickerInput } from "./color-picker-input";
import { TokenImagePicker } from "./token-image-picker";
import { HtmlContainer } from "./dm-area/components/html-container";
import { useNoteWindowActions } from "./dm-area/token-info-aside";
import { NoteReferenceField } from "./note-reference-field";
import { useRequiredContext } from "./hooks/use-required-context";
import { TokenBagContext } from "./dm-area/token-bag/token-bag-context";
import { useTokenBagLinkActions } from "./dm-area/token-bag/use-token-bag-link-actions";
import { ChatPositionContext } from "./authenticated-app-shell";
import { useSelectedItems } from "./shared-token-state";
import { MonsterSummary } from "./compendium/monster-summary";
import { parseMonster } from "./compendium/monster-format";
import { useStatBlockWindowActions } from "./compendium/stat-block-windows";
import { useCompendiumEdition } from "./compendium/compendium-edition";
import {
  useMonsterLinkChanges,
  useSelectMonsterDialog,
} from "./compendium/link-monster";
import type { sharedTokenMenuMonsterQuery } from "./__generated__/sharedTokenMenuMonsterQuery.graphql";
import type { sharedTokenMenuUpdateManyMapTokenMutation } from "./__generated__/sharedTokenMenuUpdateManyMapTokenMutation.graphql";
import type { sharedTokenMenuReferenceNoteQuery } from "./__generated__/sharedTokenMenuReferenceNoteQuery.graphql";
import {
  TokenChanges,
  UpdateTokenContext,
  useApplyTokenChangesLocally,
} from "./update-token-context";
import { useDebounceCallback } from "./hooks/use-debounce-callback";
import type {
  sharedTokenMenu_MapFragment$data,
  sharedTokenMenu_MapFragment$key,
} from "./__generated__/sharedTokenMenu_MapFragment.graphql";
import type {
  sharedTokenMenu_TokenFragment$data,
  sharedTokenMenu_TokenFragment$key,
} from "./__generated__/sharedTokenMenu_TokenFragment.graphql";

const TokenMenuExpandedStateModel = z.object({
  isTokenNoteDescriptionExpanded: z.boolean(),
  isTokenMenuExpanded: z.boolean(),
  isTokenMonsterExpanded: z.boolean().default(true),
});

const PersistedTokenMenuExpandedState = z.object({
  version: z.number(),
  state: TokenMenuExpandedStateModel,
});

type TokenMenuExpandedStateModelType = z.infer<
  typeof TokenMenuExpandedStateModel
>;

type TokenMenuExpandedState = TokenMenuExpandedStateModelType & {
  setIsTokenNoteDescriptionExpanded: (isExpanded: boolean) => void;
  setIsTokenMenuExpanded: (isExpanded: boolean) => void;
  setIsTokenMonsterExpanded: (isExpanded: boolean) => void;
};

const defaultTokenMenuExpandedStateModel: Readonly<TokenMenuExpandedStateModelType> =
  {
    isTokenNoteDescriptionExpanded: true,
    isTokenMenuExpanded: true,
    isTokenMonsterExpanded: true,
  };

const deserializeTokenMenuExpandedState = (value: string) => {
  const fallback = {
    version: 0,
    state: { ...defaultTokenMenuExpandedStateModel },
  };
  try {
    return (
      PersistedTokenMenuExpandedState.safeParse(JSON.parse(value)).data ??
      fallback
    );
  } catch {
    return fallback;
  }
};

const useTokenMenuExpandedState = create<TokenMenuExpandedState>(
  persist(
    (set) => ({
      ...defaultTokenMenuExpandedStateModel,
      setIsTokenNoteDescriptionExpanded: (isTokenNoteDescriptionExpanded) =>
        set({ isTokenNoteDescriptionExpanded }),
      setIsTokenMenuExpanded: (isTokenMenuExpanded) =>
        set({ isTokenMenuExpanded }),
      setIsTokenMonsterExpanded: (isTokenMonsterExpanded) =>
        set({ isTokenMonsterExpanded }),
    }),
    {
      name: "tokenMenuExpandedState",
      // we deserialize the value in a safe way :)
      deserialize: deserializeTokenMenuExpandedState as any,
    },
  ),
);

const tokenMenuStateSelector = (state: TokenMenuExpandedState) =>
  [state.isTokenMenuExpanded, state.setIsTokenMenuExpanded] as const;
const useTokenMenuState = () =>
  useTokenMenuExpandedState(tokenMenuStateSelector);

const tokenNoteDescriptionStateSelector = (state: TokenMenuExpandedState) =>
  [
    state.isTokenNoteDescriptionExpanded,
    state.setIsTokenNoteDescriptionExpanded,
  ] as const;
const useTokenNoteDescriptionState = () =>
  useTokenMenuExpandedState(tokenNoteDescriptionStateSelector);

const tokenMonsterStateSelector = (state: TokenMenuExpandedState) =>
  [state.isTokenMonsterExpanded, state.setIsTokenMonsterExpanded] as const;
const useTokenMonsterState = () =>
  useTokenMenuExpandedState(tokenMonsterStateSelector);

const SharedTokenMenuMapFragment = graphql`
  fragment sharedTokenMenu_MapFragment on Map {
    id
    grid {
      columnWidth
    }
    tokens {
      id
      label
      color
      isVisibleForPlayers
      isMovableByPlayers
      monsterId
      tokenImage {
        id
      }
      ...sharedTokenMenu_TokenFragment
    }
  }
`;

const SharedTokenMenuTokenFragment = graphql`
  fragment sharedTokenMenu_TokenFragment on MapToken {
    id
    x
    y
    color
    radius
    label
    rotation
    isLocked
    isMovableByPlayers
    isVisibleForPlayers
    tokenImage {
      id
    }
    referenceId
    notes
    monsterId
    tokenBagItem {
      id
      kind
      title
    }
  }
`;

export const SharedTokenMenu = (props: {
  map: sharedTokenMenu_MapFragment$key;
}) => {
  const chatPosition = React.useContext(ChatPositionContext);
  const map = useFragment(SharedTokenMenuMapFragment, props.map);
  const [selectedItems] = useSelectedItems();
  const selectedTokens = map.tokens.filter((token) =>
    selectedItems.has(token.id),
  );
  const idLength = React.useMemo(
    () => shortIdLength(map.tokens.map((token) => token.id)),
    [map.tokens],
  );

  return (
    <animated.div
      // The padding (offset by the negative margin) keeps the panel shadows
      // inside the scroll area.
      className="absolute bottom-[100px] z-[1] -m-2 flex max-h-[calc(100%-104px)] w-[316px] flex-col gap-3 overflow-y-auto p-2"
      style={{
        right:
          chatPosition !== null
            ? to(chatPosition.x, (value) => -value + 10 + chatPosition.width)
            : 10,
      }}
      onKeyDown={(ev) => ev.stopPropagation()}
    >
      {selectedTokens.length === 0 ? null : selectedTokens.length === 1 ? (
        <SingleTokenPanels
          key={selectedTokens[0].id}
          token={selectedTokens[0]}
          shortId={selectedTokens[0].id.slice(0, idLength)}
          columnWidth={map.grid?.columnWidth ?? null}
          mapId={map.id}
        />
      ) : (
        <MultiTokenPanel
          currentMapId={map.id}
          tokens={selectedTokens}
          columnWidth={map.grid?.columnWidth ?? null}
        />
      )}
    </animated.div>
  );
};

/** The shortest id prefix length, but at least 6, that tells all ids apart. */
const shortIdLength = (ids: ReadonlyArray<string>) => {
  const maxLength = Math.max(0, ...ids.map((id) => id.length));
  let length = 6;
  while (
    length < maxLength &&
    new Set(ids.map((id) => id.slice(0, length))).size < ids.length
  ) {
    length++;
  }
  return length;
};

/** A collapsible card; its expanded state is stored by the caller. */
const Panel = (props: {
  title: string;
  isExpanded: boolean;
  setIsExpanded: (isExpanded: boolean) => void;
  /** Shown next to the title, also when collapsed. */
  headerEnd?: React.ReactNode;
  children: React.ReactNode;
}) => {
  const contentId = React.useId();
  const titleId = React.useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-lg border bg-background text-sm shadow-lg"
    >
      <div className="flex items-center pr-2">
        <h2 className="min-w-0 flex-1">
          <button
            id={titleId}
            type="button"
            aria-expanded={props.isExpanded}
            aria-controls={contentId}
            className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium"
            onClick={() => props.setIsExpanded(!props.isExpanded)}
          >
            <ChevronDown
              className={cn(
                "size-4 shrink-0 transition-transform",
                !props.isExpanded && "-rotate-90",
              )}
            />
            <span className="truncate">{props.title}</span>
          </button>
        </h2>
        {props.headerEnd}
      </div>
      {props.isExpanded ? (
        <div id={contentId} className="border-t px-3 py-3">
          {props.children}
        </div>
      ) : null}
    </section>
  );
};

const Field = (props: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) => (
  <div className="grid grid-cols-[7rem_1fr] items-center gap-2">
    <Label htmlFor={props.htmlFor} className="text-xs font-normal">
      {props.label}
    </Label>
    <div className="min-w-0">{props.children}</div>
  </div>
);

const SharedTokenMenuReferenceNoteQuery = graphql`
  query sharedTokenMenuReferenceNoteQuery($noteId: ID!) {
    note(documentId: $noteId) {
      id
      documentId
      title
      content
    }
  }
`;

const NoteAsidePreview = (props: {
  queryReference: PreloadedQuery<sharedTokenMenuReferenceNoteQuery>;
}) => {
  const { note } = usePreloadedQuery<sharedTokenMenuReferenceNoteQuery>(
    SharedTokenMenuReferenceNoteQuery,
    props.queryReference,
  );
  const [show, setShow] = useTokenNoteDescriptionState();
  const actions = useNoteWindowActions();

  if (note == null) {
    return null;
  }

  return (
    <Panel title={note.title} isExpanded={show} setIsExpanded={setShow}>
      <div className="max-h-[300px] overflow-y-auto">
        <HtmlContainer markdown={note.content} />
      </div>
      <div className="flex justify-end pt-2">
        <Button
          size="xs"
          variant="outline"
          onClick={() => actions.focusOrShowNoteInNewWindow(note.documentId)}
        >
          Open
        </Button>
      </div>
    </Panel>
  );
};

const SharedTokenMenuMonsterQuery = graphql`
  query sharedTokenMenuMonsterQuery(
    $uid: String!
    $edition: CompendiumEdition
  ) {
    compendiumMonster(uid: $uid, edition: $edition) {
      id
      name
      edition
      data
    }
  }
`;

const MonsterAsidePreview = (props: { uid: string }) => {
  const [edition] = useCompendiumEdition();
  const { compendiumMonster: monster } =
    useLazyLoadQuery<sharedTokenMenuMonsterQuery>(
      SharedTokenMenuMonsterQuery,
      { uid: props.uid, edition },
      { fetchPolicy: "store-or-network" },
    );
  const parsed = React.useMemo(
    () => (monster ? parseMonster(monster.data) : null),
    [monster],
  );
  const [show, setShow] = useTokenMonsterState();
  const windowActions = useStatBlockWindowActions();

  return (
    <Panel
      title={monster?.name ?? "Stat block unavailable"}
      isExpanded={show}
      setIsExpanded={setShow}
    >
      {parsed && monster ? (
        <>
          <MonsterSummary
            monster={parsed}
            is2024={monster.edition === "RULES_2024"}
          />
          <div className="flex justify-end pt-2">
            <Button
              size="xs"
              variant="outline"
              onClick={() => windowActions.open(props.uid)}
            >
              Open stat block
            </Button>
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          The linked monster is not in the compendium. Its data may have been
          removed.
        </p>
      )}
    </Panel>
  );
};

/** Link, open or remove the compendium monster of one or more tokens. */
const MonsterReferenceField = (props: {
  /** Uid of the linked monster when all tokens share it. */
  value: string | null;
  /** Whether any of the tokens is linked. */
  isLinked: boolean;
  tokenCount: number;
  /** Title of the tokens, used as the initial monster search. */
  tokenLabel: string;
  columnWidth: number;
  onChange: (changes: TokenChanges) => void;
}) => {
  const windowActions = useStatBlockWindowActions();
  const [selectMonsterDialog, showSelectMonsterDialog] =
    useSelectMonsterDialog();
  const getLinkChanges = useMonsterLinkChanges();
  const showDialog = () =>
    showSelectMonsterDialog(
      props.tokenCount,
      props.tokenLabel.trim(),
      async (monster, options) => {
        props.onChange(
          await getLinkChanges(monster, options, props.columnWidth),
        );
      },
    );

  return (
    <div className="flex flex-wrap gap-1">
      {props.value ? (
        <Button
          size="xs"
          variant="outline"
          onClick={() => props.value && windowActions.open(props.value)}
        >
          Open
        </Button>
      ) : null}
      <Button size="xs" variant="outline" onClick={showDialog}>
        {props.isLinked ? "Change" : "Link"}
      </Button>
      {props.isLinked ? (
        <Button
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

type EditedField = "position" | "radius" | "rotation" | "color";

type TokenValues = {
  x: number;
  y: number;
  radius: number;
  rotation: number;
  color: string;
};

const radiusFactors = [0.25, 0.5, 1, 2, 3];

const textSaveDelay = 400;

/**
 * Applies token changes locally right away and sends them to the server in
 * batches: once no change happened for `delay` ms, on `flush`, on unmount and
 * when the page is left.
 */
const useBufferedTokenChanges = (tokenId: string) => {
  const updateToken = React.useContext(UpdateTokenContext);
  const applyLocally = useApplyTokenChangesLocally();
  const updateTokenRef = React.useRef(updateToken);
  React.useEffect(() => {
    updateTokenRef.current = updateToken;
  });
  const pendingChanges = React.useRef<TokenChanges | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = React.useCallback(() => {
    clearTimeout(timer.current);
    if (pendingChanges.current) {
      updateTokenRef.current(tokenId, pendingChanges.current);
      pendingChanges.current = null;
    }
  }, [tokenId]);

  React.useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  const change = (changes: TokenChanges, delay = 100) => {
    applyLocally(tokenId, changes);
    pendingChanges.current = { ...pendingChanges.current, ...changes };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
  };

  return { change, flush };
};

const SingleTokenPanels = (props: {
  token: sharedTokenMenu_TokenFragment$key;
  shortId: string;
  columnWidth: number | null;
  mapId: string;
}) => {
  const token = useFragment(SharedTokenMenuTokenFragment, props.token);
  const { change, flush } = useBufferedTokenChanges(token.id);
  const idPrefix = React.useId();

  /** Fields being edited in the panel are not overwritten by server updates. */
  const editedFields = React.useRef(new Set<EditedField>()).current;
  const editHandlers = (field: EditedField) => ({
    onFocus: () => editedFields.add(field),
    onBlur: () => editedFields.delete(field),
  });

  const [values, setValues] = React.useState<TokenValues>(() => ({
    x: token.x,
    y: token.y,
    radius: token.radius,
    rotation: token.rotation,
    color: token.color ?? "rgb(255, 255, 255)",
  }));

  React.useEffect(() => {
    setValues((values) => ({
      x: editedFields.has("position") ? values.x : token.x,
      y: editedFields.has("position") ? values.y : token.y,
      radius: editedFields.has("radius") ? values.radius : token.radius,
      rotation: editedFields.has("rotation") ? values.rotation : token.rotation,
      color: editedFields.has("color")
        ? values.color
        : (token.color ?? values.color),
    }));
  }, [
    editedFields,
    token.x,
    token.y,
    token.radius,
    token.rotation,
    token.color,
  ]);

  const changeValues = (changes: Partial<TokenValues>) => {
    setValues((values) => ({ ...values, ...changes }));
    change(changes);
  };

  const [show, setShow] = useTokenMenuState();
  const columnWidth = props.columnWidth ?? 150;
  const [noteQueryReference] =
    useQueryReference<sharedTokenMenuReferenceNoteQuery>(
      SharedTokenMenuReferenceNoteQuery,
      token.referenceId == null ? null : { noteId: token.referenceId },
    );

  return (
    <>
      {token.monsterId == null ? null : (
        <ErrorBoundary fallback={null}>
          <React.Suspense fallback={null}>
            <MonsterAsidePreview uid={token.monsterId} />
          </React.Suspense>
        </ErrorBoundary>
      )}
      {token.referenceId == null || noteQueryReference === null ? null : (
        <ErrorBoundary fallback={null}>
          <React.Suspense fallback={null}>
            <NoteAsidePreview queryReference={noteQueryReference} />
          </React.Suspense>
        </ErrorBoundary>
      )}
      <Panel
        title="Token Properties"
        isExpanded={show}
        setIsExpanded={setShow}
        headerEnd={<TokenId id={token.id} shortId={props.shortId} />}
      >
        <div className="flex flex-col gap-3">
          {token.tokenBagItem ? (
            <TokenBagLink
              item={token.tokenBagItem}
              mapId={props.mapId}
              tokenId={token.id}
            />
          ) : null}
          <Field label="Position" htmlFor={`${idPrefix}-x`}>
            <div className="flex gap-1" {...editHandlers("position")}>
              <NumberInput
                id={`${idPrefix}-x`}
                aria-label="X"
                className="h-8"
                step={1}
                value={Math.round(values.x)}
                onValueChange={(x) => changeValues({ x })}
              />
              <NumberInput
                aria-label="Y"
                className="h-8"
                step={1}
                value={Math.round(values.y)}
                onValueChange={(y) => changeValues({ y })}
              />
            </div>
          </Field>
          <Field label="Size" htmlFor={`${idPrefix}-radius`}>
            <div className="flex flex-col gap-1">
              <NumberInput
                id={`${idPrefix}-radius`}
                className="h-8"
                min={1}
                step={1}
                value={values.radius}
                onValueChange={(radius) => changeValues({ radius })}
                {...editHandlers("radius")}
              />
              <div
                className="flex gap-1"
                role="group"
                aria-label="Size relative to the grid"
              >
                {radiusFactors.map((factor) => (
                  <Button
                    key={factor}
                    size="xs"
                    variant="outline"
                    className="flex-1 px-0"
                    onClick={() =>
                      changeValues({
                        radius: (columnWidth / 2) * factor * 0.9,
                      })
                    }
                  >
                    {factor}x
                  </Button>
                ))}
              </div>
            </div>
          </Field>
          <Field label="Rotation" htmlFor={`${idPrefix}-rotation`}>
            <div className="flex items-center gap-2">
              <Slider
                id={`${idPrefix}-rotation`}
                min={0}
                max={360}
                step={1}
                value={[values.rotation]}
                onValueChange={([rotation]) => changeValues({ rotation })}
                {...editHandlers("rotation")}
              />
              <span className="w-8 text-right text-xs text-muted-foreground tabular-nums">
                {Math.round(values.rotation)}°
              </span>
            </div>
          </Field>
          <Field label="Position locked" htmlFor={`${idPrefix}-locked`}>
            <Switch
              id={`${idPrefix}-locked`}
              checked={token.isLocked}
              onCheckedChange={(isLocked) => change({ isLocked })}
            />
          </Field>
          <Field label="Title" htmlFor={`${idPrefix}-label`}>
            <TokenTextField
              id={`${idPrefix}-label`}
              value={token.label}
              onChange={(label) => change({ label }, textSaveDelay)}
              onBlur={flush}
            />
          </Field>
          {token.tokenImage ? null : (
            <Field label="Color" htmlFor={`${idPrefix}-color`}>
              <div {...editHandlers("color")}>
                <ColorPickerInput
                  id={`${idPrefix}-color`}
                  color={values.color}
                  onChange={(color) => changeValues({ color })}
                />
              </div>
            </Field>
          )}
          <Field label="Visible to players" htmlFor={`${idPrefix}-visible`}>
            <Switch
              id={`${idPrefix}-visible`}
              checked={token.isVisibleForPlayers}
              onCheckedChange={(isVisibleForPlayers) =>
                change({ isVisibleForPlayers })
              }
            />
          </Field>
          <Field label="Movable by players" htmlFor={`${idPrefix}-movable`}>
            <Switch
              id={`${idPrefix}-movable`}
              checked={token.isMovableByPlayers}
              onCheckedChange={(isMovableByPlayers) =>
                change({ isMovableByPlayers })
              }
            />
          </Field>
          <Field label="Note">
            <NoteReferenceField
              value={token.referenceId ?? null}
              onChange={(referenceId) =>
                change({
                  reference: referenceId
                    ? { type: "note", id: referenceId }
                    : null,
                })
              }
            />
          </Field>
          <Field label="Image">
            <TokenImagePicker
              value={token.tokenImage?.id ?? null}
              onChange={(tokenImageId) => change({ tokenImageId })}
            />
          </Field>
          <Field label="Stat block">
            <MonsterReferenceField
              value={token.monsterId ?? null}
              isLinked={token.monsterId != null}
              tokenCount={1}
              tokenLabel={token.label}
              columnWidth={columnWidth}
              onChange={(changes) => {
                if (changes.radius !== undefined) {
                  setValues((values) => ({
                    ...values,
                    radius: changes.radius!,
                  }));
                }
                change(changes);
              }}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={`${idPrefix}-notes`}
              className="text-xs font-normal"
            >
              DM notes
            </Label>
            <TokenTextField
              id={`${idPrefix}-notes`}
              multiline
              placeholder="Only visible to you, e.g. HP 12/20"
              value={token.notes ?? ""}
              onChange={(notes) => change({ notes }, textSaveDelay)}
              onBlur={flush}
            />
          </div>
        </div>
      </Panel>
    </>
  );
};

const TokenBagLink = (props: {
  item: NonNullable<sharedTokenMenu_TokenFragment$data["tokenBagItem"]>;
  mapId: string;
  tokenId: string;
}) => {
  const { setEditor } = useRequiredContext(TokenBagContext);
  const { unlink } = useTokenBagLinkActions(props.mapId);
  const isUnique = props.item.kind === "UNIQUE";
  return (
    <div className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs">
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="min-w-0 flex-1 truncate">
            {isUnique ? "Unique" : "From template"}:{" "}
            <span className="font-medium">{props.item.title}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {isUnique
            ? "Title, color, image, note and DM notes are the same on every map this token is on."
            : "A copy of a Token Bag template. Changes only affect this token."}
        </TooltipContent>
      </Tooltip>
      {isUnique ? (
        <Button
          size="xs"
          variant="ghost"
          onClick={() => setEditor({ type: "edit", id: props.item.id })}
        >
          Edit
        </Button>
      ) : null}
      <Button size="xs" variant="ghost" onClick={() => unlink(props.tokenId)}>
        Unlink
      </Button>
    </div>
  );
};

const TokenId = (props: { id: string; shortId: string }) => (
  <div className="flex shrink-0 items-center gap-1 text-xs">
    <span className="text-muted-foreground">ID</span>
    <Tooltip>
      <TooltipTrigger asChild>
        <code tabIndex={0} className="rounded bg-muted px-1.5 py-0.5 font-mono">
          {props.shortId}
        </code>
      </TooltipTrigger>
      <TooltipContent className="font-mono">{props.id}</TooltipContent>
    </Tooltip>
    {typeof navigator.clipboard?.writeText === "function" ? (
      <IconButton
        label="Copy token ID"
        size="icon-xs"
        onClick={() =>
          navigator.clipboard.writeText(props.id).then(
            () => toast.success("Copied token ID."),
            () => toast.error("Could not copy the token ID."),
          )
        }
      >
        <Copy />
      </IconButton>
    ) : null}
  </div>
);

/**
 * Once edited, keeps the typed text until the field loses focus, while the
 * store may receive older values, e.g. the server echoing earlier keystrokes.
 */
const TokenTextField = ({
  value: storedValue,
  onChange,
  onBlur,
  multiline = false,
  ...props
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  multiline?: boolean;
  placeholder?: string;
}) => {
  const [value, setValue] = React.useState(storedValue);
  const [isEditing, setIsEditing] = React.useState(false);
  const [previousStoredValue, setPreviousStoredValue] =
    React.useState(storedValue);
  if (storedValue !== previousStoredValue) {
    setPreviousStoredValue(storedValue);
    if (!isEditing) {
      setValue(storedValue);
    }
  }
  const fieldProps = {
    ...props,
    value,
    onChange: (
      ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      setIsEditing(true);
      setValue(ev.target.value);
      onChange(ev.target.value);
    },
    onBlur: () => {
      setIsEditing(false);
      onBlur();
    },
  };
  return multiline ? (
    <Textarea {...fieldProps} className="max-h-40 min-h-16 resize-none" />
  ) : (
    <Input {...fieldProps} className="h-8" />
  );
};

const SharedTokenMenuUpdateManyMapTokenMutation = graphql`
  mutation sharedTokenMenuUpdateManyMapTokenMutation(
    $input: MapTokenUpdateManyInput!
  ) {
    mapTokenUpdateMany(input: $input)
  }
`;

const MultiTokenPanel = (props: {
  currentMapId: string;
  tokens: sharedTokenMenu_MapFragment$data["tokens"];
  columnWidth: number | null;
}) => {
  const applyLocally = useApplyTokenChangesLocally();
  const [mutate] = useMutation<sharedTokenMenuUpdateManyMapTokenMutation>(
    SharedTokenMenuUpdateManyMapTokenMutation,
  );
  const idPrefix = React.useId();
  const [firstToken] = props.tokens;
  const tokenIds = props.tokens.map((token) => token.id);

  const update = (
    properties: sharedTokenMenuUpdateManyMapTokenMutation["variables"]["input"]["properties"],
  ) =>
    mutate({
      variables: {
        input: {
          mapId: props.currentMapId,
          tokenIds,
          properties,
        },
      },
    });
  const applyToAll = (changes: TokenChanges) => {
    for (const id of tokenIds) {
      applyLocally(id, changes);
    }
  };

  const [color, setColor] = React.useState(firstToken.color);
  const pendingColor = React.useRef(color);
  const saveColor = useDebounceCallback(() => {
    update({ color: pendingColor.current });
  }, 300);

  const [show, setShow] = useTokenMenuState();

  return (
    <Panel
      title={`${props.tokens.length} Tokens selected`}
      isExpanded={show}
      setIsExpanded={setShow}
    >
      <div className="flex flex-col gap-3">
        {props.tokens.every((token) => token.tokenImage) ? null : (
          <Field label="Color" htmlFor={`${idPrefix}-color`}>
            <ColorPickerInput
              id={`${idPrefix}-color`}
              color={color}
              onChange={(color) => {
                setColor(color);
                applyToAll({ color });
                pendingColor.current = color;
                saveColor();
              }}
            />
          </Field>
        )}
        <Field label="Visible to players" htmlFor={`${idPrefix}-visible`}>
          <Switch
            id={`${idPrefix}-visible`}
            checked={props.tokens.every((token) => token.isVisibleForPlayers)}
            onCheckedChange={(isVisibleForPlayers) => {
              applyToAll({ isVisibleForPlayers });
              update({ isVisibleForPlayers });
            }}
          />
        </Field>
        <Field label="Movable by players" htmlFor={`${idPrefix}-movable`}>
          <Switch
            id={`${idPrefix}-movable`}
            checked={props.tokens.every((token) => token.isMovableByPlayers)}
            onCheckedChange={(isMovableByPlayers) => {
              applyToAll({ isMovableByPlayers });
              update({ isMovableByPlayers });
            }}
          />
        </Field>
        <Field label="Image">
          <TokenImagePicker
            value={
              props.tokens.some((token) => token.tokenImage) ? "some" : null
            }
            onChange={(tokenImageId) => update({ tokenImageId })}
          />
        </Field>
        <Field label="Stat block">
          <MonsterReferenceField
            value={
              props.tokens.every(
                (token) => token.monsterId === firstToken.monsterId,
              )
                ? (firstToken.monsterId ?? null)
                : null
            }
            isLinked={props.tokens.some((token) => token.monsterId != null)}
            tokenCount={props.tokens.length}
            tokenLabel={
              props.tokens.every((token) => token.label === firstToken.label)
                ? firstToken.label
                : ""
            }
            columnWidth={props.columnWidth ?? 150}
            onChange={(changes) => {
              applyToAll(changes);
              update({
                monsterId: changes.monsterId,
                label: changes.label,
                radius: changes.radius,
                tokenImageId: changes.tokenImageId,
              });
            }}
          />
        </Field>
      </div>
    </Panel>
  );
};
