import * as React from "react";
import useAsyncEffect from "@n1ru4l/use-async-effect";
import { graphql, useLazyLoadQuery, useMutation } from "react-relay";
import { BookOpen, Compass, ZoomIn, ZoomOut } from "lucide-react";
import {
  TOOLBAR_THICKNESS,
  Toolbar,
  ToolbarButton,
  ToolbarLogo,
  ToolbarLongPressButton,
} from "./toolbar";
import { SplashScreen } from "./splash-screen";
import { AuthenticationScreen } from "./authentication-screen";
import { ApiFetch, fetchApi } from "./dm-area/fetch-context";
import { AuthenticatedAppShell } from "./authenticated-app-shell";
import { useSocket } from "./socket";
import { animated, useSpring, to } from "@react-spring/web";
import type { MapControlInterface } from "./map-engine/map-control";
import { useGesture } from "react-use-gesture";
import { useWindowDimensions } from "./hooks/use-window-dimensions";
import { usePersistedState } from "./hooks/use-persisted-state";
import {
  ComponentWithPropsTuple,
  FlatContextProvider,
} from "./flat-context-provider";
import { MarkAreaToolContext } from "./map-tools/mark-area-map-tool";
import { useNoteWindowActions } from "./dm-area/token-info-aside";
import { playerArea_PlayerMap_ActiveMapQuery } from "./__generated__/playerArea_PlayerMap_ActiveMapQuery.graphql";
import { playerArea_MapPingMutation } from "./__generated__/playerArea_MapPingMutation.graphql";
import { TokenChanges, UpdateTokenContext } from "./update-token-context";
import { PixiMapView } from "./map-engine/pixi-map-view";
import { shortcuts } from "./keyboard-shortcuts";

const TOOLBAR_MARGIN = 12;

const PlayerMap_ActiveMapQuery = graphql`
  query playerArea_PlayerMap_ActiveMapQuery @live {
    activeMap {
      id
      ...pixiMapView_MapFragment
    }
  }
`;

const MapPingMutation = graphql`
  mutation playerArea_MapPingMutation($input: MapPingInput!) {
    mapPing(input: $input)
  }
`;

const PlayerMap = ({
  fetch,
  socket,
  isMapOnly,
}: {
  fetch: ApiFetch;
  socket: ReturnType<typeof useSocket>;
  isMapOnly: boolean;
}) => {
  // Refetched when the tab becomes visible, as the connection may have been dropped meanwhile.
  const [fetchKey, setFetchKey] = React.useState(0);
  const { activeMap } = useLazyLoadQuery<playerArea_PlayerMap_ActiveMapQuery>(
    PlayerMap_ActiveMapQuery,
    {},
    { fetchPolicy: "store-and-network", fetchKey },
  );
  const [mapPing] = useMutation<playerArea_MapPingMutation>(MapPingMutation);

  const mapId = activeMap?.id ?? null;
  const showSplashScreen = mapId === null;

  const controlRef = React.useRef<MapControlInterface | null>(null);

  React.useEffect(() => {
    const listener = () => {
      if (document.hidden === false) {
        setFetchKey((fetchKey) => fetchKey + 1);
      }
    };

    window.document.addEventListener("visibilitychange", listener, false);

    return () =>
      window.document.removeEventListener("visibilitychange", listener, false);
  }, []);

  const updateToken = React.useCallback(
    ({ id, ...updates }: { id: string } & TokenChanges) => {
      if (mapId) {
        fetch(`/map/${mapId}/token/${id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...updates,
            socketId: socket.id,
          }),
        });
      }
    },
    [mapId, fetch, socket.id],
  );

  const [toolbarPosition, toolbarPositionApi] = useSpring(() => ({
    position: [
      TOOLBAR_MARGIN,
      window.innerHeight - TOOLBAR_THICKNESS - TOOLBAR_MARGIN,
    ] as [number, number],
    snapped: true,
  }));

  const [showItems, setShowItems] = React.useState(true);

  const isDraggingRef = React.useRef(false);

  const windowDimensions = useWindowDimensions();

  React.useEffect(() => {
    const position = toolbarPosition.position.get();
    const snapped = toolbarPosition.snapped.get();
    const y = position[1] + TOOLBAR_THICKNESS + TOOLBAR_MARGIN;
    if (y > windowDimensions.height || snapped) {
      toolbarPositionApi.start({
        position: [
          position[0],
          windowDimensions.height - TOOLBAR_THICKNESS - TOOLBAR_MARGIN,
        ],
        snapped: true,
      });
    }
  }, [windowDimensions]);

  const handler = useGesture(
    {
      onDrag: (state) => {
        toolbarPositionApi.start({
          position: state.movement,
          snapped:
            state.movement[1] ===
            windowDimensions.height - TOOLBAR_THICKNESS - 10,
          immediate: true,
        });
      },
      onClick: () => {
        if (isDraggingRef.current) {
          isDraggingRef.current = false;
          return;
        }
        setShowItems((showItems) => !showItems);
      },
    },
    {
      drag: {
        initial: () => toolbarPosition.position.get(),
        bounds: {
          left: 10,
          right: windowDimensions.width - TOOLBAR_THICKNESS - 10,
          top: 10,
          bottom: windowDimensions.height - TOOLBAR_THICKNESS - 10,
        },
        threshold: 5,
      },
    },
  );
  const noteWindowActions = useNoteWindowActions();
  return (
    <>
      <div
        style={{
          cursor: "grab",
          background: "black",
          height: "100vh",
        }}
      >
        <FlatContextProvider
          value={[
            [
              MarkAreaToolContext.Provider,
              {
                value: {
                  onMarkArea: ([x, y]) => {
                    if (mapId) {
                      mapPing({
                        variables: {
                          input: {
                            mapId,
                            x,
                            y,
                          },
                        },
                      });
                    }
                  },
                },
              },
            ] as ComponentWithPropsTuple<
              React.ComponentProps<typeof MarkAreaToolContext.Provider>
            >,
            [
              UpdateTokenContext.Provider,
              {
                value: (id, { x, y }) => updateToken({ id, x, y }),
              },
            ] as ComponentWithPropsTuple<
              React.ComponentProps<typeof UpdateTokenContext.Provider>
            >,
          ]}
        >
          {activeMap ? (
            <PixiMapView
              map={activeMap}
              activeTool={null}
              controlRef={controlRef}
              fogOpacity={1}
            />
          ) : null}
        </FlatContextProvider>
      </div>
      {!showSplashScreen ? (
        isMapOnly ? null : (
          <>
            <animated.div
              className="pointer-events-none absolute top-0 left-0 flex select-none"
              style={{
                transform: to(
                  [toolbarPosition.position],
                  ([x, y]) => `translate(${x}px, ${y}px)`,
                ),
              }}
            >
              <Toolbar orientation="horizontal" aria-label="Map">
                <ToolbarLogo
                  {...handler()}
                  className="cursor-grab touch-none"
                  role="button"
                  aria-label={showItems ? "Hide toolbar" : "Show toolbar"}
                  aria-expanded={showItems}
                  tabIndex={0}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      setShowItems((showItems) => !showItems);
                    }
                  }}
                />
                {showItems ? (
                  <>
                    <ToolbarButton
                      icon={<Compass />}
                      label="Center Map"
                      shortcut={shortcuts.fitMap}
                      onClick={() => {
                        controlRef.current?.controls.center();
                      }}
                      onTouchStart={(ev) => {
                        ev.preventDefault();
                        controlRef.current?.controls.center();
                      }}
                    />
                    <ToolbarLongPressButton
                      icon={<ZoomIn />}
                      label="Zoom In"
                      shortcut={shortcuts.zoomIn}
                      onClick={() => {
                        controlRef.current?.controls.zoomIn();
                      }}
                      onLongPress={() => {
                        const interval = setInterval(() => {
                          controlRef.current?.controls.zoomIn();
                        }, 100);
                        return () => clearInterval(interval);
                      }}
                    />
                    <ToolbarLongPressButton
                      icon={<ZoomOut />}
                      label="Zoom Out"
                      shortcut={shortcuts.zoomOut}
                      onClick={() => {
                        controlRef.current?.controls.zoomOut();
                      }}
                      onLongPress={() => {
                        const interval = setInterval(() => {
                          controlRef.current?.controls.zoomOut();
                        }, 100);
                        return () => clearInterval(interval);
                      }}
                    />
                    <ToolbarButton
                      icon={<BookOpen />}
                      label="Notes"
                      onClick={() => {
                        noteWindowActions.showNoteInWindow(
                          null,
                          "note-editor",
                          true,
                        );
                      }}
                    />
                  </>
                ) : null}
              </Toolbar>
            </animated.div>
          </>
        )
      ) : (
        <div className="absolute inset-0">
          <SplashScreen text="Ready." />
        </div>
      )}
    </>
  );
};

const usePcPassword = () =>
  usePersistedState<string>("pcPassword", {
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
      return "";
    },
  });

const AuthenticatedContent: React.FC<
  React.PropsWithChildren<{
    pcPassword: string;
    localFetch: ApiFetch;
    isMapOnly: boolean;
  }>
> = (props) => {
  const socket = useSocket();

  return (
    <AuthenticatedAppShell
      password={props.pcPassword}
      socket={socket}
      isMapOnly={props.isMapOnly}
      role="Player"
    >
      <PlayerMap
        fetch={props.localFetch}
        socket={socket}
        isMapOnly={props.isMapOnly}
      />
    </AuthenticatedAppShell>
  );
};

export const PlayerArea: React.FC<
  React.PropsWithChildren<{
    password: string | null;
    isMapOnly: boolean;
  }>
> = (props) => {
  const [pcPassword, setPcPassword] = usePcPassword();
  const initialPcPassword = React.useRef(pcPassword);
  let usedPassword = pcPassword;
  // the password in the query parameters has priority.
  if (pcPassword === initialPcPassword.current && props.password) {
    usedPassword = props.password;
  }

  const [mode, setMode] = React.useState("LOADING");

  const localFetch = React.useCallback(
    (path: string, init?: RequestInit) => {
      return fetchApi(usedPassword, path, init).then((res) => {
        if (res.status === 401) {
          console.error("Unauthenticated access.");
          setMode("AUTHENTICATE");
        }
        return res;
      });
    },
    [usedPassword],
  );

  useAsyncEffect(
    function* () {
      const result: any = yield localFetch("/auth").then((res) => res.json());
      if (!result.data.role) {
        setMode("AUTHENTICATE");
        return;
      }
      setMode("READY");
    },
    [localFetch],
  );

  if (mode === "LOADING") {
    return <SplashScreen text="Loading..." />;
  }

  if (mode === "AUTHENTICATE") {
    return (
      <AuthenticationScreen
        requiredRole="PC"
        fetch={localFetch}
        onAuthenticate={(password) => {
          setPcPassword(password);
        }}
      />
    );
  }

  if (mode === "READY") {
    return (
      <AuthenticatedContent
        localFetch={localFetch}
        pcPassword={usedPassword}
        isMapOnly={props.isMapOnly}
      />
    );
  }

  throw new Error("Invalid mode.");
};
