import * as React from "react";
import useAsyncEffect from "@n1ru4l/use-async-effect";
import { commitMutation } from "relay-runtime";

import {
  graphql,
  usePreloadedQuery,
  useRelayEnvironment,
  type PreloadedQuery,
} from "react-relay";
import { SelectMapModal } from "./select-map-modal";
import { ImportFileModal } from "./import-file-modal";
import { MediaLibrary } from "./media-library";
import { useSocket } from "../socket";
import { buildApiUrl } from "../public-url";
import { AuthenticationScreen } from "../authentication-screen";
import { SplashScreen } from "../splash-screen";
import { fetchApi, FetchContext } from "./fetch-context";
import { ISendRequestTask, sendRequest } from "../http-request";
import { AuthenticatedAppShell } from "../authenticated-app-shell";
import { TokenBagContextProvider } from "./token-bag/token-bag-context";
import { usePersistedState } from "../hooks/use-persisted-state";
import { DmMap } from "./dm-map";
import { Socket } from "socket.io-client";
import type { TokenChanges } from "../update-token-context";
import { isFileDrag } from "../hooks/use-drop-zone";
import { useNoteWindowActions } from "./token-info-aside";
import type { MapControlInterface } from "../map-engine/map-control";
import { useTokenImageUpload } from "./token-image-upload";
import { useLiveQueryReference } from "../relay-utilities";
import { dmAreaTokenAddManyMutation } from "./__generated__/dmAreaTokenAddManyMutation.graphql";
import { dmArea_MapQuery } from "./__generated__/dmArea_MapQuery.graphql";
import type { tableDisplay_DisplaysQuery } from "./__generated__/tableDisplay_DisplaysQuery.graphql";
import { DisplaysQuery } from "./table-display";

const useLoadedMapId = () =>
  usePersistedState<string | null>("loadedMapId", {
    encode: (value) => JSON.stringify(value),
    decode: (rawValue) => {
      if (typeof rawValue === "string") {
        try {
          const parsedValue = JSON.parse(rawValue);
          if (typeof parsedValue === "string") {
            return parsedValue;
          }
        } catch {}
      }

      return null;
    },
  });

const useDmPassword = () =>
  usePersistedState<string>("dmPassword", {
    encode: (value) => JSON.stringify(value),
    decode: (value) => {
      try {
        if (typeof value === "string") {
          const parsedValue = JSON.parse(value);
          if (typeof parsedValue === "string") {
            return parsedValue;
          }
        }
      } catch {}
      return "";
    },
  });

type Mode =
  | {
      title: "LOADING";
      data: null;
    }
  | {
      title: "SHOW_MAP_LIBRARY";
    }
  | {
      title: "EDIT_MAP";
    }
  | {
      title: "MEDIA_LIBRARY";
    };

const createInitialMode = (): Mode => ({
  title: "LOADING",
  data: null,
});

const DmAreaTokenAddManyMutation = graphql`
  mutation dmAreaTokenAddManyMutation($input: MapTokenAddManyInput!) {
    mapTokenAddMany(input: $input)
  }
`;

const DmArea_MapQuery = graphql`
  query dmArea_MapQuery($loadedMapId: ID!, $noMap: Boolean!) @live {
    map(id: $loadedMapId) @skip(if: $noMap) {
      id
      ...dmMap_DMMapFragment
    }
    activeMap {
      id
    }
  }
`;

const Content = (props: {
  socket: Socket;
  password: string;
}): React.ReactElement => {
  const [loadedMapId, setLoadedMapId] = useLoadedMapId();
  // The current map stays visible while the next one loads.
  const [queryReference] = useLiveQueryReference<dmArea_MapQuery>(
    DmArea_MapQuery,
    { loadedMapId: loadedMapId ?? "", noMap: loadedMapId === null },
  );
  const [displaysQueryReference] =
    useLiveQueryReference<tableDisplay_DisplaysQuery>(DisplaysQuery, {});

  return queryReference && displaysQueryReference ? (
    <MapContent
      {...props}
      queryReference={queryReference}
      displaysQueryReference={displaysQueryReference}
      loadedMapId={loadedMapId}
      setLoadedMapId={setLoadedMapId}
    />
  ) : (
    <SplashScreen text="Loading..." />
  );
};

const MapContent = ({
  socket,
  password: dmPassword,
  queryReference,
  displaysQueryReference,
  loadedMapId,
  setLoadedMapId,
}: {
  socket: Socket;
  password: string;
  queryReference: PreloadedQuery<dmArea_MapQuery>;
  displaysQueryReference: PreloadedQuery<tableDisplay_DisplaysQuery>;
  loadedMapId: string | null;
  setLoadedMapId: (loadedMapId: string | null) => void;
}): React.ReactElement => {
  const data = usePreloadedQuery<dmArea_MapQuery>(
    DmArea_MapQuery,
    queryReference,
  );

  const activeMapId = data.activeMap?.id;
  React.useEffect(() => {
    if (loadedMapId === null && activeMapId) {
      setLoadedMapId(activeMapId);
    }
  }, [activeMapId, loadedMapId, setLoadedMapId]);

  // EDIT_MAP, SHOW_MAP_LIBRARY
  const [mode, setMode] = React.useState<Mode>(createInitialMode);

  const localFetch = React.useCallback(
    (path: string, init?: RequestInit) => {
      return fetchApi(dmPassword, path, init).then((res) => {
        if (res.status === 401) {
          console.error("Unauthenticated access.");
          throw new Error("Unauthenticated access.");
        }
        return res;
      });
    },
    [dmPassword],
  );

  const updateToken = React.useCallback(
    (id: string, updates: TokenChanges) => {
      localFetch(`/map/${loadedMapId}/token/${id}`, {
        method: "PATCH",
        // Completes updates that are sent while the page unloads.
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...updates, socketId: socket.id }),
      });
    },
    [loadedMapId, localFetch, socket.id],
  );

  const dmPasswordRef = React.useRef(dmPassword);

  React.useEffect(() => {
    dmPasswordRef.current = dmPassword;
  });

  const sendLiveMapTaskRef = React.useRef<null | ISendRequestTask>(null);
  const sendLiveMap = React.useCallback(
    async (blob: Blob) => {
      const loadedMapId = data.map?.id;

      if (!loadedMapId) {
        return;
      }

      if (sendLiveMapTaskRef.current) {
        sendLiveMapTaskRef.current.abort();
      }

      const image = new File([blob], "fog.live.png", {
        type: "image/png",
      });

      const formData = new FormData();
      formData.append("image", image);

      const task = sendRequest({
        url: buildApiUrl(`/map/${loadedMapId}/send`),
        method: "POST",
        body: formData,
        headers: {
          Authorization: dmPassword ? `Bearer ${dmPassword}` : null,
        },
      });
      sendLiveMapTaskRef.current = task;
      const result = await task.done;
      if (result.type !== "success") {
        return;
      }
    },
    [data.map?.id, dmPassword],
  );

  const sendProgressFogTaskRef = React.useRef<null | ISendRequestTask>(null);
  const saveFogProgress = React.useCallback(
    async (blob: Blob) => {
      const loadedMapId = data.map?.id;

      if (!loadedMapId) {
        return;
      }

      if (sendProgressFogTaskRef.current) {
        sendProgressFogTaskRef.current.abort();
      }

      const formData = new FormData();

      formData.append(
        "image",
        new File([blob], "fog.png", {
          type: "image/png",
        }),
      );

      const task = sendRequest({
        url: buildApiUrl(`/map/${loadedMapId}/fog`),
        method: "POST",
        body: formData,
        headers: {
          Authorization: dmPassword ? `Bearer ${dmPassword}` : null,
        },
      });
      sendProgressFogTaskRef.current = task;
      const result = await task.done;
      if (result.type !== "success") {
        return;
      }
    },
    [data.map?.id, dmPassword],
  );

  const hideMap = React.useCallback(async () => {
    await localFetch("/active-map", {
      method: "POST",
      body: JSON.stringify({
        mapId: null,
      }),
      headers: {
        "Content-Type": "application/json",
      },
    });
  }, [localFetch]);

  const showMapModal = React.useCallback(() => {
    setMode({ title: "SHOW_MAP_LIBRARY" });
  }, []);

  const [importModalFile, setImportModalFile] = React.useState<null | File>(
    null,
  );

  const actions = useNoteWindowActions();
  const controlRef = React.useRef<MapControlInterface | null>(null);

  const dragRef = React.useRef(0);
  const [isDraggingFile, setIsDraggingFile] = React.useState(false);

  const objectUrlCleanupRef = React.useRef<null | (() => void)>(null);
  React.useEffect(
    () => () => {
      objectUrlCleanupRef.current?.();
    },
    [],
  );
  const [cropperNode, selectFile] = useTokenImageUpload();
  const relayEnvironment = useRelayEnvironment();

  return (
    <FetchContext.Provider value={localFetch}>
      {!data.map || mode.title === "SHOW_MAP_LIBRARY" ? (
        <SelectMapModal
          canClose={data.map !== null}
          loadedMapId={loadedMapId}
          liveMapId={data.map?.id ?? null}
          closeModal={() => {
            setMode({ title: "EDIT_MAP" });
          }}
          setLoadedMapId={(loadedMapId) => {
            setMode({ title: "EDIT_MAP" });
            setLoadedMapId(loadedMapId);
          }}
        />
      ) : null}
      {mode.title === "MEDIA_LIBRARY" ? (
        <MediaLibrary
          onClose={() => {
            setMode({ title: "EDIT_MAP" });
          }}
        />
      ) : null}
      {data.map != null ? (
        <div
          className="flex h-dvh bg-black"
          onDragEnter={(ev) => {
            if (isFileDrag(ev) === false) {
              return;
            }
            ev.dataTransfer.dropEffect = "copy";
            dragRef.current++;
            setIsDraggingFile(dragRef.current !== 0);
            ev.preventDefault();
          }}
          onDragLeave={(ev) => {
            if (isFileDrag(ev) === false) {
              return;
            }
            dragRef.current--;
            setIsDraggingFile(dragRef.current !== 0);
            ev.preventDefault();
          }}
          onDragOver={(ev) => {
            if (isFileDrag(ev) === false) {
              return;
            }
            ev.preventDefault();
          }}
          onDrop={(ev) => {
            ev.preventDefault();
            if (isFileDrag(ev) === false) {
              return;
            }
            dragRef.current = 0;
            setIsDraggingFile(dragRef.current !== 0);

            const [file] = Array.from(ev.dataTransfer.files);

            if (!file?.type.match(/image/)) {
              return;
            }
            const control = controlRef.current;
            if (!control) {
              return;
            }
            const coords = control.clientToImage([ev.clientX, ev.clientY]);

            const addTokenWithImageId = (tokenImageId: string) => {
              commitMutation<dmAreaTokenAddManyMutation>(relayEnvironment, {
                mutation: DmAreaTokenAddManyMutation,
                variables: {
                  input: {
                    mapId: data.map!.id,
                    tokens: [
                      {
                        color: "red",
                        x: coords[0],
                        y: coords[1],
                        rotation: 0,
                        isVisibleForPlayers: false,
                        isMovableByPlayers: false,
                        isLocked: false,
                        tokenImageId,
                        label: "",
                      },
                    ],
                  },
                },
              });
            };

            selectFile(file, [], ({ tokenImageId }) => {
              addTokenWithImageId(tokenImageId);
            });
          }}
        >
          {cropperNode}
          {isDraggingFile ? (
            <div className="absolute inset-x-0 top-3 z-50 flex justify-center">
              <DropZone
                onDragEnter={(ev) => {
                  if (isFileDrag(ev) === false) {
                    return;
                  }
                  ev.dataTransfer.dropEffect = "copy";
                  dragRef.current++;
                  setIsDraggingFile(dragRef.current !== 0);
                  ev.preventDefault();
                }}
                onDragLeave={(ev) => {
                  if (isFileDrag(ev) === false) {
                    return;
                  }
                  dragRef.current--;
                  setIsDraggingFile(dragRef.current !== 0);
                  ev.preventDefault();
                }}
                onDragOver={(ev) => {
                  if (isFileDrag(ev) === false) {
                    return;
                  }
                  ev.preventDefault();
                }}
                onDrop={(ev) => {
                  ev.preventDefault();
                  if (isFileDrag(ev) === false) {
                    return;
                  }

                  dragRef.current = 0;
                  setIsDraggingFile(dragRef.current !== 0);

                  ev.stopPropagation();
                  const [file] = Array.from(ev.dataTransfer.files);
                  if (file) {
                    setImportModalFile(file);
                  }
                }}
              >
                Import Map or Media Library Item
              </DropZone>
            </div>
          ) : null}
          <div
            style={{
              flex: 1,
              position: "relative",
              overflow: "hidden",
            }}
          >
            <DmMap
              controlRef={controlRef}
              password={dmPassword}
              map={data.map}
              displaysQueryReference={displaysQueryReference}
              liveMapId={data.activeMap?.id ?? null}
              sendLiveMap={sendLiveMap}
              saveFogProgress={saveFogProgress}
              hideMap={hideMap}
              showMapModal={showMapModal}
              openNotes={() => {
                actions.showNoteInWindow(null, "note-editor", true);
              }}
              openMediaLibrary={() => {
                setMode({ title: "MEDIA_LIBRARY" });
              }}
              updateToken={updateToken}
            />
          </div>
        </div>
      ) : null}
      {importModalFile ? (
        <ImportFileModal
          file={importModalFile}
          close={() => setImportModalFile(null)}
        />
      ) : null}
    </FetchContext.Provider>
  );
};

const DmAreaRenderer = ({
  password,
}: {
  password: string;
}): React.ReactElement => {
  const socket = useSocket();

  return (
    // Above the app shell, so that note and stat block windows can add to the Token Bag.
    <TokenBagContextProvider>
      <AuthenticatedAppShell
        socket={socket}
        password={password}
        isMapOnly={false}
        role="DM"
      >
        <Content socket={socket} password={password} />
      </AuthenticatedAppShell>
    </TokenBagContextProvider>
  );
};

export const DmArea = () => {
  const [dmPassword, setDmPassword] = useDmPassword();
  // "authenticate" | "authenticated"
  const [mode, setMode] = React.useState("loading");

  const localFetch = React.useCallback(
    (path: string, init?: RequestInit) => {
      return fetchApi(dmPassword, path, init).then((res) => {
        if (res.status === 401) {
          console.error("Unauthenticated access.");
          throw new Error("Unauthenticated access.");
        }
        return res;
      });
    },
    [dmPassword],
  );

  useAsyncEffect(
    function* (_, c) {
      const result: { data: { role: string } } = yield* c(
        localFetch("/auth").then((res) => res.json()),
      );
      if (!result.data.role || result.data.role !== "DM") {
        setMode("authenticate");
        return;
      }
      setMode("authenticated");
    },
    [localFetch],
  );

  if (mode === "loading") {
    return <SplashScreen text="Loading...." />;
  } else if (mode === "authenticate") {
    return (
      <AuthenticationScreen
        onAuthenticate={(password) => {
          setDmPassword(password);
          setMode("authenticated");
        }}
        fetch={localFetch}
        requiredRole="DM"
      />
    );
  } else if (mode === "authenticated") {
    return <DmAreaRenderer password={dmPassword} />;
  }
  return null;
};

type DropZoneProps = {
  children: React.ReactNode;
} & Pick<
  React.ComponentProps<"div">,
  "onDragEnter" | "onDragOver" | "onDragLeave" | "onDrop"
>;

const DropZone = ({
  children,
  ...props
}: DropZoneProps): React.ReactElement => (
  <div
    className="rounded-xl border-2 border-dashed border-primary bg-background px-8 py-6 text-sm font-medium shadow-lg"
    {...props}
  >
    {children}
  </div>
);
