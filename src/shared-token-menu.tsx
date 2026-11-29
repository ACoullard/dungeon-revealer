import * as React from "react";
import { animated, to } from "@react-spring/web";
import { ChevronDown } from "lucide-react";
import {
  graphql,
  useFragment,
  useLazyLoadQuery,
  useMutation,
} from "react-relay";
import { ErrorBoundary } from "./error-boundary";
import create from "zustand";
import { persist } from "zustand/middleware";
import * as Json from "fp-ts/Json";
import { flow, identity } from "fp-ts/function";
import * as E from "fp-ts/Either";
import * as io from "io-ts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { NumberInput } from "@/components/number-input";
import { cn } from "@/lib/utils";
import { ColorPickerInput } from "./color-picker-input";
import { TokenImagePicker } from "./token-image-picker";
import { HtmlContainer } from "./dm-area/components/html-container";
import { useNoteWindowActions } from "./dm-area/token-info-aside";
import { useShowSelectNoteModal } from "./dm-area/select-note-modal";
import { ChatPositionContext } from "./authenticated-app-shell";
import { useSelectedItems } from "./shared-token-state";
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
import type { sharedTokenMenu_TokenFragment$key } from "./__generated__/sharedTokenMenu_TokenFragment.graphql";

const TokenMenuExpandedStateModel = io.type({
  isTokenNoteDescriptionExpanded: io.boolean,
  isTokenMenuExpanded: io.boolean,
});

const PersistedValue = <TType extends io.Type<any>>(stateModel: TType) =>
  io.type({
    version: io.number,
    state: stateModel,
  });

type TokenMenuExpandedStateModelType = io.TypeOf<
  typeof TokenMenuExpandedStateModel
>;

type TokenMenuExpandedState = TokenMenuExpandedStateModelType & {
  setIsTokenNoteDescriptionExpanded: (isExpanded: boolean) => void;
  setIsTokenMenuExpanded: (isExpanded: boolean) => void;
};

const defaultTokenMenuExpandedStateModel: Readonly<TokenMenuExpandedStateModelType> =
  {
    isTokenNoteDescriptionExpanded: true,
    isTokenMenuExpanded: true,
  };

const deserializeTokenMenuExpandedState = flow(
  Json.parse,
  E.chainW(PersistedValue(TokenMenuExpandedStateModel).decode),
  E.fold(
    () => ({
      version: 0,
      state: { ...defaultTokenMenuExpandedStateModel },
    }),
    identity,
  ),
);

const useTokenMenuExpandedState = create<TokenMenuExpandedState>(
  persist(
    (set) => ({
      ...defaultTokenMenuExpandedStateModel,
      setIsTokenNoteDescriptionExpanded: (isTokenNoteDescriptionExpanded) =>
        set({ isTokenNoteDescriptionExpanded }),
      setIsTokenMenuExpanded: (isTokenMenuExpanded) =>
        set({ isTokenMenuExpanded }),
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

const SharedTokenMenuMapFragment = graphql`
  fragment sharedTokenMenu_MapFragment on Map {
    id
    grid {
      columnWidth
    }
    tokens {
      id
      color
      isVisibleForPlayers
      isMovableByPlayers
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

  return (
    <animated.div
      className="absolute bottom-[100px] z-[1] flex w-[300px] flex-col gap-3"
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
          columnWidth={map.grid?.columnWidth ?? null}
        />
      ) : (
        <MultiTokenPanel currentMapId={map.id} tokens={selectedTokens} />
      )}
    </animated.div>
  );
};

/** A collapsible card; its expanded state is stored by the caller. */
const Panel = (props: {
  title: string;
  isExpanded: boolean;
  setIsExpanded: (isExpanded: boolean) => void;
  children: React.ReactNode;
}) => {
  const contentId = React.useId();
  const titleId = React.useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-lg border bg-background text-sm shadow-lg"
    >
      <h2>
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

const NoteAsidePreview = (props: { noteId: string }) => {
  const { note } = useLazyLoadQuery<sharedTokenMenuReferenceNoteQuery>(
    SharedTokenMenuReferenceNoteQuery,
    { noteId: props.noteId },
    { fetchPolicy: "store-and-network" },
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

const NoteReferenceField = (props: {
  value: string | null;
  onChange: (noteId: string | null) => void;
}) => {
  const noteWindowActions = useNoteWindowActions();
  const [selectNoteModal, showSelectNoteModal] = useShowSelectNoteModal();
  return (
    <div className="flex gap-2">
      {props.value ? (
        <>
          <Button
            size="xs"
            variant="outline"
            onClick={() =>
              props.value &&
              noteWindowActions.focusOrShowNoteInNewWindow(props.value)
            }
          >
            Open note
          </Button>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => props.onChange(null)}
          >
            Remove
          </Button>
        </>
      ) : (
        <Button
          size="xs"
          variant="outline"
          onClick={() => showSelectNoteModal(props.onChange)}
        >
          Link note
        </Button>
      )}
      {selectNoteModal}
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

const SingleTokenPanels = (props: {
  token: sharedTokenMenu_TokenFragment$key;
  columnWidth: number | null;
}) => {
  const token = useFragment(SharedTokenMenuTokenFragment, props.token);
  const updateToken = React.useContext(UpdateTokenContext);
  const applyLocally = useApplyTokenChangesLocally();
  const tokenId = token.id;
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

  const pendingChanges = React.useRef<TokenChanges>({});
  const save = useDebounceCallback(() => {
    updateToken(tokenId, pendingChanges.current);
    pendingChanges.current = {};
  }, 100);
  const change = (changes: TokenChanges) => {
    applyLocally(tokenId, changes);
    Object.assign(pendingChanges.current, changes);
    save();
  };
  const changeValues = (changes: Partial<TokenValues>) => {
    setValues((values) => ({ ...values, ...changes }));
    change(changes);
  };

  const [show, setShow] = useTokenMenuState();
  const columnWidth = props.columnWidth ?? 150;

  return (
    <>
      {token.referenceId == null ? null : (
        <ErrorBoundary fallback={null}>
          <React.Suspense fallback={null}>
            <NoteAsidePreview noteId={token.referenceId} />
          </React.Suspense>
        </ErrorBoundary>
      )}
      <Panel title="Token Properties" isExpanded={show} setIsExpanded={setShow}>
        <div className="flex flex-col gap-3">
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
            <TokenLabelInput
              id={`${idPrefix}-label`}
              value={token.label}
              onChange={(label) => change({ label })}
            />
          </Field>
          <Field label="Color" htmlFor={`${idPrefix}-color`}>
            <div {...editHandlers("color")}>
              <ColorPickerInput
                id={`${idPrefix}-color`}
                color={values.color}
                onChange={(color) => changeValues({ color })}
              />
            </div>
          </Field>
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
        </div>
      </Panel>
    </>
  );
};

/** Keeps the typed text while the server echoes earlier keystrokes back. */
const TokenLabelInput = (props: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) => {
  const [value, setValue] = React.useState(props.value);
  const [isFocused, setIsFocused] = React.useState(false);
  const [previousValue, setPreviousValue] = React.useState(props.value);
  if (props.value !== previousValue) {
    setPreviousValue(props.value);
    if (!isFocused) {
      setValue(props.value);
    }
  }
  return (
    <Input
      id={props.id}
      className="h-8"
      value={value}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onChange={(ev) => {
        setValue(ev.target.value);
        props.onChange(ev.target.value);
      }}
    />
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
      </div>
    </Panel>
  );
};
