import * as React from "react";
import { RelayEnvironmentProvider } from "react-relay";
import { Socket as IOSocket } from "socket.io-client";
import { createEnvironment } from "./relay-environment";
import { useStaticRef } from "./hooks/use-static-ref";
import { SplashScreen } from "./splash-screen";
import { MessageCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chat } from "./chat";
import { useChatSoundsAndUnreadCount } from "./chat/chat";
import { useLogInMutation } from "./chat/log-in-mutation";
import { NoteSearch } from "./note-search/note-search";
import {
  TokenInfoAside,
  NoteWindowContextProvider,
} from "./dm-area/token-info-aside";
import { SoundSettingsProvider } from "./sound-settings";
import { animated, useSpring } from "@react-spring/web";
import type { SpringValue } from "@react-spring/web";
import { useWindowDimensions } from "./hooks/use-window-dimensions";
import { SplashShareImage } from "./splash-share-image";
import { usePersistedState } from "./hooks/use-persisted-state";
import { AccessTokenProvider } from "./hooks/use-access-token";
import { ErrorBoundary } from "./error-boundary";
import {
  StatBlockWindows,
  StatBlockWindowsProvider,
} from "./compendium/stat-block-windows";
import { CompendiumEditionProvider } from "./compendium/compendium-edition";

const useShowChatState = () =>
  usePersistedState<"show" | "hidden">("chat.state", {
    encode: (value) => value,
    decode: (value) => {
      if (
        typeof value !== "string" ||
        ["show", "hidden"].includes(value) === false
      ) {
        return "show";
      }
      return value as "show" | "hidden";
    },
  });

const useShowDiceRollNotesState = () =>
  usePersistedState<"show" | "hidden">("chat.showDiceRollNotes", {
    encode: (value) => value,
    decode: (value) => {
      if (
        typeof value !== "string" ||
        ["show", "hidden"].includes(value) === false
      ) {
        return "hidden";
      }
      return value as "show" | "hidden";
    },
  });

const CHAT_WIDTH = 400;
const CHAT_BUTTONS_WIDTH = 90;

const useChatWidth = () => {
  const windowDimensions = useWindowDimensions();

  let chatWidth = CHAT_WIDTH;

  if (chatWidth + CHAT_BUTTONS_WIDTH > windowDimensions.width) {
    chatWidth = windowDimensions.width - CHAT_BUTTONS_WIDTH;
  }
  return chatWidth;
};

const AuthenticatedAppShellRenderer: React.FC<
  React.PropsWithChildren<{ isMapOnly: boolean }>
> = ({ isMapOnly, children }) => {
  const [chatState, setShowChatState] = useShowChatState();
  const [diceRollNotesState, setDiceRollNotesState] =
    useShowDiceRollNotesState();

  const toggleShowDiceRollNotes = React.useCallback(() => {
    setDiceRollNotesState((state) => (state === "show" ? "hidden" : "show"));
  }, []);

  const [isLoggedIn, logIn] = useLogInMutation();

  const [hasUnreadMessages, resetUnreadMessages] = useChatSoundsAndUnreadCount(
    chatState,
    isLoggedIn,
  );

  React.useEffect(() => {
    logIn();
  }, [logIn]);

  const [showSearch, setShowSearch] = React.useState(false);

  React.useEffect(() => {
    if (!isLoggedIn) return;

    const listener = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.keyCode === 70) {
        ev.preventDefault();
        setShowSearch(true);
      }
    };

    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isLoggedIn]);

  const chatWidth = useChatWidth();

  const chatPosition = useSpring({
    x: chatState === "hidden" ? chatWidth : 0,
  });

  const chatPositionContextValue = React.useMemo(() => {
    return {
      width: chatWidth,
      x: chatPosition.x,
    };
  }, [chatWidth, chatPosition.x]);

  if (isLoggedIn === false) {
    return null;
  }

  return (
    <ChatPositionContext.Provider value={chatPositionContextValue}>
      <NoteWindowContextProvider>
        <CompendiumEditionProvider>
          <StatBlockWindowsProvider>
            <div className="relative flex h-full overflow-hidden">
              <div
                style={{ flex: 1, position: "relative", overflow: "hidden" }}
              >
                <ErrorBoundary
                  fallback={
                    <SplashScreen text="Something went wrong. Reload the page to try again." />
                  }
                >
                  <React.Suspense fallback={<SplashScreen text="Loading..." />}>
                    {children}
                  </React.Suspense>
                </ErrorBoundary>
              </div>
              <ErrorBoundary fallback={null}>
                <React.Suspense fallback={null}>
                  <SplashShareImage />
                </React.Suspense>
              </ErrorBoundary>
              {isMapOnly === false ? (
                <React.Fragment>
                  <animated.div
                    style={{
                      display: "flex",
                      position: "absolute",
                      right: 0,
                      height: "100%",
                      transform: chatPosition.x.to(
                        (value) => `translateX(${value}px)`,
                      ),
                      pointerEvents: "none",
                    }}
                  >
                    <div className="pointer-events-auto mt-2.5 mr-2.5 flex gap-2 self-start">
                      <Button
                        variant="outline"
                        size="icon"
                        className="shadow-md"
                        aria-label="Search notes"
                        title="Search notes (Ctrl+Shift+F)"
                        onClick={() => setShowSearch(true)}
                      >
                        <Search />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="relative shadow-md"
                        aria-label={
                          chatState === "show" ? "Hide chat" : "Show chat"
                        }
                        aria-expanded={chatState === "show"}
                        onClick={() => {
                          resetUnreadMessages();
                          setShowChatState((showChat) =>
                            showChat === "show" ? "hidden" : "show",
                          );
                        }}
                      >
                        <MessageCircle />
                        {hasUnreadMessages ? (
                          <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-destructive">
                            <span className="sr-only">Unread messages</span>
                          </span>
                        ) : null}
                      </Button>
                    </div>
                    <div
                      className="pointer-events-auto h-full border-l bg-background"
                      style={{ width: chatWidth }}
                    >
                      <ErrorBoundary fallback={null}>
                        <React.Suspense fallback={null}>
                          <Chat
                            toggleShowDiceRollNotes={toggleShowDiceRollNotes}
                          />
                        </React.Suspense>
                      </ErrorBoundary>
                    </div>
                  </animated.div>
                </React.Fragment>
              ) : null}
            </div>
            {isMapOnly === false ? (
              <React.Fragment>
                <TokenInfoAside />
                <StatBlockWindows />
                {showSearch ? (
                  <NoteSearch close={() => setShowSearch(false)} />
                ) : null}
                {diceRollNotesState === "show" ? (
                  <React.Suspense fallback={null}>
                    <DiceRollNotes close={toggleShowDiceRollNotes} />
                  </React.Suspense>
                ) : null}
              </React.Fragment>
            ) : null}
          </StatBlockWindowsProvider>
        </CompendiumEditionProvider>
      </NoteWindowContextProvider>
    </ChatPositionContext.Provider>
  );
};

export const ChatPositionContext = React.createContext<{
  width: number;
  x: SpringValue<number>;
} | null>(null);

const DiceRollNotes = React.lazy(() =>
  import("./chat/dice-roll-notes").then((mod) => ({
    default: mod.DiceRollNotes,
  })),
);

export type ConnectionMode =
  | "connected"
  | "authenticating"
  | "authenticated"
  | "connecting"
  | "disconnected";

export type AuthenticatedRole = "DM" | "Player";

const RoleContext = React.createContext<AuthenticatedRole>("Player");

export const useViewerRole = (): AuthenticatedRole =>
  React.useContext(RoleContext);

/**
 * Authenticates the socket, also after reconnecting.
 *
 * With `isExclusiveTab`, only one tab is used at a time: the others are
 * disconnected upon opening dungeon-revealer in another tab, which prevents
 * message, user connect and music sound effect spamming. Use incognito mode for
 * a second tab.
 */
export const useSocketAuthentication = (
  socket: IOSocket,
  password: string,
  role: AuthenticatedRole,
  { isExclusiveTab }: { isExclusiveTab: boolean },
): ConnectionMode => {
  const [connectionMode, setConnectionMode] =
    React.useState<ConnectionMode>("connecting");

  React.useEffect(() => {
    const authenticate = () => {
      socket.emit("authenticate", {
        password: password,
        desiredRole: role === "DM" ? "admin" : "user",
      });
    };
    // Also fires after reconnecting.
    const onConnect = () => {
      setConnectionMode("connected");
      authenticate();
    };
    const onAuthenticated = () => setConnectionMode("authenticated");
    const onDisconnect = () => setConnectionMode("disconnected");

    socket.on("connect", onConnect);
    socket.on("authenticated", onAuthenticated);
    socket.on("disconnect", onDisconnect);

    if (socket.connected) {
      authenticate();
    }

    const cleanUpExclusiveTab = isExclusiveTab
      ? disconnectOtherTabs(socket)
      : undefined;

    return () => {
      socket.off("connect", onConnect);
      socket.off("authenticated", onAuthenticated);
      socket.off("disconnect", onDisconnect);
      cleanUpExclusiveTab?.();
    };
  }, [socket, password, role, isExclusiveTab]);

  return connectionMode;
};

const disconnectOtherTabs = (socket: IOSocket) => {
  const tabId = String(
    parseInt(localStorage.getItem("app.tabId") || "0", 10) + 1,
  );
  localStorage.setItem("app.tabId", tabId);
  localStorage.setItem("app.activeTabId", tabId);

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === "app.activeTabId" && ev.newValue !== tabId) {
      socket.disconnect();
    }
  };
  const onFocus = () => {
    localStorage.setItem("app.activeTabId", tabId);
    if (!socket.connected) {
      socket.connect();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onFocus);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", onFocus);
  };
};

export const AuthenticatedAppShell: React.FC<
  React.PropsWithChildren<{
    socket: IOSocket;
    password: string;
    isMapOnly: boolean;
    role: AuthenticatedRole;
  }>
> = ({ socket, password, isMapOnly, role, children }) => {
  const relayEnvironment = useStaticRef(() => createEnvironment(socket));
  const connectionMode = useSocketAuthentication(socket, password, role, {
    isExclusiveTab: true,
  });

  if (connectionMode !== "authenticated") {
    return <SplashScreen text={connectionMode} />;
  }

  return (
    <RoleContext.Provider value={role}>
      <AccessTokenProvider value={password}>
        <SoundSettingsProvider>
          <RelayEnvironmentProvider environment={relayEnvironment}>
            <AuthenticatedAppShellRenderer isMapOnly={isMapOnly}>
              {children}
            </AuthenticatedAppShellRenderer>
          </RelayEnvironmentProvider>
        </SoundSettingsProvider>
      </AccessTokenProvider>
    </RoleContext.Provider>
  );
};
