import * as React from "react";
import { animated, to } from "@react-spring/web";
import { Box } from "@chakra-ui/react";
import { buttonGroup, useControls, useCreateStore, LevaInputs } from "leva";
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
import { ThemedLevaPanel } from "./themed-leva-panel";
import { ChatPositionContext } from "./authenticated-app-shell";
import { useSelectedItems } from "./shared-token-state";
import { levaPluginTokenImage } from "./leva-plugin/leva-plugin-token-image";
import type { sharedTokenMenuUpdateManyMapTokenMutation } from "./__generated__/sharedTokenMenuUpdateManyMapTokenMutation.graphql";
import type { sharedTokenMenuReferenceNoteQuery } from "./__generated__/sharedTokenMenuReferenceNoteQuery.graphql";
import { levaPluginNotePreview } from "./leva-plugin/leva-plugin-note-preview";
import { levaPluginNoteReference } from "./leva-plugin/leva-plugin-note-reference";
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
      style={{
        position: "absolute",
        bottom: 100,
        right:
          chatPosition !== null
            ? to(chatPosition.x, (value) => -value + 10 + chatPosition.width)
            : 10,
        // @ts-ignore
        zIndex: 1,
        width: 300,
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

const TokenNotePreview = (props: {
  id: string;
  markdown: string;
  title: string;
}) => {
  const store = useCreateStore();

  useControls(
    {
      " ": levaPluginNotePreview({
        value: {
          id: props.id,
          markdown: props.markdown,
        },
      }),
    },
    { store },
  );

  const [show, setShow] = useTokenNoteDescriptionState();

  return (
    <Box marginBottom="3">
      <ThemedLevaPanel
        store={store}
        fill={true}
        hideCopyButton
        titleBar={{
          filter: false,
          drag: false,
          title: props.title,
        }}
        collapsed={{
          collapsed: !show,
          onChange: (collapsed) => setShow(!collapsed),
        }}
      />
    </Box>
  );
};

const NoteAsidePreview = (props: { noteId: string }) => {
  const { note } = useLazyLoadQuery<sharedTokenMenuReferenceNoteQuery>(
    SharedTokenMenuReferenceNoteQuery,
    { noteId: props.noteId },
    { fetchPolicy: "store-and-network" },
  );

  if (note == null) {
    return null;
  }

  return (
    <TokenNotePreview
      id={note.documentId}
      markdown={note.content}
      title={note.title}
    />
  );
};

type EditedField = "position" | "radius" | "rotation" | "color";

const SingleTokenPanels = (props: {
  token: sharedTokenMenu_TokenFragment$key;
  columnWidth: number | null;
}) => {
  const token = useFragment(SharedTokenMenuTokenFragment, props.token);
  const updateToken = React.useContext(UpdateTokenContext);
  const applyLocally = useApplyTokenChangesLocally();
  const tokenId = token.id;

  /** Fields being edited in the panel are not overwritten by server updates. */
  const editedFields = React.useRef(new Set<EditedField>()).current;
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
  const changeRef = React.useRef(change);
  const columnWidthRef = React.useRef(props.columnWidth ?? 150);
  React.useEffect(() => {
    changeRef.current = change;
    columnWidthRef.current = props.columnWidth ?? 150;
  });

  const editHandlers = (field: EditedField) => ({
    onEditStart: () => editedFields.add(field),
    onEditEnd: () => editedFields.delete(field),
  });

  const store = useCreateStore();
  const [, setValues] = useControls(
    () => ({
      position: {
        type: LevaInputs.VECTOR2D,
        label: "Position",
        value: [token.x, token.y],
        step: 1,
        onChange: ([x, y]: [number, number], _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ x, y });
          }
        },
        ...editHandlers("position"),
      },
      radius: {
        type: LevaInputs.NUMBER,
        label: "Size",
        value: token.radius,
        step: 1,
        min: 1,
        onChange: (radius: number, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ radius });
          }
        },
        ...editHandlers("radius"),
      },
      radiusOptions: buttonGroup({
        label: null,
        opts: Object.fromEntries(
          [0.25, 0.5, 1, 2, 3].map((factor) => [
            `${factor}x`,
            () =>
              changeRef.current({
                radius: (columnWidthRef.current / 2) * factor * 0.9,
              }),
          ]),
        ),
      }),
      rotation: {
        type: LevaInputs.NUMBER,
        label: "Rotation",
        min: 0,
        max: 360,
        step: 1,
        value: token.rotation,
        onChange: (rotation: number, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ rotation });
          }
        },
        ...editHandlers("rotation"),
      },
      isLocked: {
        type: LevaInputs.BOOLEAN,
        label: "Position locked",
        value: token.isLocked,
        onChange: (isLocked: boolean, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ isLocked });
          }
        },
        transient: false,
      },
      text: {
        type: LevaInputs.STRING,
        label: "Title",
        value: token.label,
        onChange: (label: string, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ label });
          }
        },
        transient: false,
      },
      color: {
        type: LevaInputs.COLOR,
        label: "Color",
        value: token.color ?? "rgb(255, 255, 255)",
        onChange: (color: string, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ color });
          }
        },
        transient: false,
        ...editHandlers("color"),
      },
      isVisibleForPlayers: {
        type: LevaInputs.BOOLEAN,
        label: "Visible to players",
        value: token.isVisibleForPlayers,
        onChange: (isVisibleForPlayers: boolean, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ isVisibleForPlayers });
          }
        },
        transient: false,
      },
      isMovableByPlayers: {
        type: LevaInputs.BOOLEAN,
        label: "Movable by players",
        value: token.isMovableByPlayers,
        onChange: (isMovableByPlayers: boolean, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ isMovableByPlayers });
          }
        },
        transient: false,
      },
      referenceId: levaPluginNoteReference({
        value: token.referenceId ?? null,
        onChange: (referenceId: string | null, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({
              reference: referenceId ? { type: "note", id: referenceId } : null,
            });
          }
        },
        transient: false,
      }),
      tokenImageId: levaPluginTokenImage({
        value: token.tokenImage?.id ?? null,
        onChange: (tokenImageId: null | string, _, { initial, fromPanel }) => {
          if (!initial && fromPanel) {
            changeRef.current({ tokenImageId });
          }
        },
        transient: false,
      }),
    }),
    { store },
  );

  React.useEffect(() => {
    const values: Record<string, unknown> = {
      text: token.label,
      isLocked: token.isLocked,
      isMovableByPlayers: token.isMovableByPlayers,
      isVisibleForPlayers: token.isVisibleForPlayers,
      referenceId: token.referenceId ?? null,
      tokenImageId: token.tokenImage?.id ?? null,
    };
    if (!editedFields.has("position")) {
      values.position = [token.x, token.y];
    }
    if (!editedFields.has("radius")) {
      values.radius = token.radius;
    }
    if (!editedFields.has("rotation")) {
      values.rotation = token.rotation;
    }
    if (!editedFields.has("color")) {
      values.color = token.color;
    }
    setValues(values);
  }, [
    setValues,
    editedFields,
    token.x,
    token.y,
    token.radius,
    token.rotation,
    token.label,
    token.color,
    token.isLocked,
    token.isMovableByPlayers,
    token.isVisibleForPlayers,
    token.referenceId,
    token.tokenImage?.id,
  ]);

  const [show, setShow] = useTokenMenuState();

  return (
    <>
      {token.referenceId == null ? null : (
        <ErrorBoundary fallback={null}>
          <React.Suspense fallback={null}>
            <NoteAsidePreview noteId={token.referenceId} />
          </React.Suspense>
        </ErrorBoundary>
      )}
      <ThemedLevaPanel
        store={store}
        fill={true}
        hideCopyButton
        titleBar={{
          filter: false,
          drag: false,
          title: "Token Properties",
        }}
        collapsed={{
          collapsed: !show,
          onChange: (collapsed) => setShow(!collapsed),
        }}
      />
    </>
  );
};

const SharedTokenMenuUpdateManyMapTokenMutation = graphql`
  mutation sharedTokenMenuUpdateManyMapTokenMutation(
    $input: MapTokenUpdateManyInput!
  ) {
    mapTokenUpdateMany(input: $input)
  }
`;

/** Lets the image picker offer any image while some selected tokens have one. */
const SOME_TOKEN_IMAGE =
  "__ID_THAT_WILL_NOT_COLLIDE_SO_WE_CAN_CHOOSE_ANY_IMAGE__";

const MultiTokenPanel = (props: {
  currentMapId: string;
  tokens: sharedTokenMenu_MapFragment$data["tokens"];
}) => {
  const store = useCreateStore();
  const applyLocally = useApplyTokenChangesLocally();
  const [mutate] = useMutation<sharedTokenMenuUpdateManyMapTokenMutation>(
    SharedTokenMenuUpdateManyMapTokenMutation,
  );

  const tokenIdsRef = React.useRef(props.tokens.map((token) => token.id));
  React.useEffect(() => {
    tokenIdsRef.current = props.tokens.map((token) => token.id);
  });

  const tokenImageId = props.tokens.some((token) => token.tokenImage)
    ? SOME_TOKEN_IMAGE
    : null;

  const update = (
    properties: sharedTokenMenuUpdateManyMapTokenMutation["variables"]["input"]["properties"],
  ) =>
    mutate({
      variables: {
        input: {
          mapId: props.currentMapId,
          tokenIds: tokenIdsRef.current,
          properties,
        },
      },
    });
  const applyToAll = (changes: TokenChanges) => {
    for (const id of tokenIdsRef.current) {
      applyLocally(id, changes);
    }
  };
  const actionsRef = React.useRef({ update, applyToAll });
  React.useEffect(() => {
    actionsRef.current = { update, applyToAll };
  });

  const [, set] = useControls(
    () => {
      const [firstToken] = props.tokens;
      return {
        color: {
          type: LevaInputs.COLOR,
          label: "Color",
          value: firstToken.color,
          onChange: (color: string, _, { initial, fromPanel }) => {
            if (!initial && fromPanel) {
              actionsRef.current.applyToAll({ color });
            }
          },
          onEditEnd: (color: string) => actionsRef.current.update({ color }),
        },
        isVisibleForPlayers: {
          type: LevaInputs.BOOLEAN,
          label: "Visible to players",
          value: firstToken.isVisibleForPlayers,
          onChange: (
            isVisibleForPlayers: boolean,
            _,
            { initial, fromPanel },
          ) => {
            if (!initial && fromPanel) {
              actionsRef.current.applyToAll({ isVisibleForPlayers });
              actionsRef.current.update({ isVisibleForPlayers });
            }
          },
        },
        isMovableByPlayers: {
          type: LevaInputs.BOOLEAN,
          label: "Movable by players",
          value: firstToken.isMovableByPlayers,
          onChange: (
            isMovableByPlayers: boolean,
            _,
            { initial, fromPanel },
          ) => {
            if (!initial && fromPanel) {
              actionsRef.current.applyToAll({ isMovableByPlayers });
              actionsRef.current.update({ isMovableByPlayers });
            }
          },
        },
        tokenImageId: levaPluginTokenImage({
          value: tokenImageId,
          onChange: (
            tokenImageId: null | string,
            _,
            { initial, fromPanel },
          ) => {
            if (!initial && fromPanel) {
              actionsRef.current.update({ tokenImageId });
            }
          },
          transient: false,
        }),
      };
    },
    { store },
  );

  React.useEffect(() => {
    set({ tokenImageId });
  }, [set, tokenImageId]);

  const selectedCount = props.tokens.length;

  const [show, setShow] = useTokenMenuState();

  return (
    <ThemedLevaPanel
      store={store}
      fill={true}
      hideCopyButton
      titleBar={{
        filter: false,
        drag: false,
        title: `${selectedCount} Token selected`,
      }}
      collapsed={{
        collapsed: !show,
        onChange: (collapsed) => setShow(!collapsed),
      }}
    />
  );
};
