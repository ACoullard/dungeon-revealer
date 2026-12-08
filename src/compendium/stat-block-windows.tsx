import * as React from "react";
import { DraggableWindow } from "../draggable-window";
import { ErrorBoundary } from "../error-boundary";
import { useViewerRole } from "../authenticated-app-shell";
import { MonsterName, MonsterStatBlock } from "./monster-stat-block";
import { AddToTokenBagContextMenu } from "../dm-area/token-bag/add-to-token-bag-menu";

type StatBlockWindow = {
  uid: string;
  /** Cascades windows that are open at the same time. */
  slot: number;
};

type StatBlockWindowActions = {
  /** Brings the monster's window to the front, opening it if needed. */
  open: (uid: string) => void;
  close: (uid: string) => void;
};

const StatBlockWindowsContext = React.createContext<{
  windows: StatBlockWindow[];
  actions: StatBlockWindowActions;
} | null>(null);

export const StatBlockWindowsProvider = (props: {
  children: React.ReactNode;
}): React.ReactElement => {
  // Array order is the stacking order; the last window is in front.
  const [windows, setWindows] = React.useState<StatBlockWindow[]>([]);
  const actions = React.useMemo<StatBlockWindowActions>(
    () => ({
      open: (uid) =>
        setWindows((windows) => {
          const existing = windows.find((window) => window.uid === uid);
          if (existing && windows[windows.length - 1] === existing) {
            return windows;
          }
          const usedSlots = new Set(windows.map((window) => window.slot));
          let slot = 0;
          while (usedSlots.has(slot)) slot++;
          return [
            ...windows.filter((window) => window.uid !== uid),
            existing ?? { uid, slot },
          ];
        }),
      close: (uid) =>
        setWindows((windows) => windows.filter((window) => window.uid !== uid)),
    }),
    [],
  );
  const value = React.useMemo(() => ({ windows, actions }), [windows, actions]);
  return (
    <StatBlockWindowsContext.Provider value={value}>
      {props.children}
    </StatBlockWindowsContext.Provider>
  );
};

const useStatBlockWindowsContext = () => {
  const context = React.useContext(StatBlockWindowsContext);
  if (!context) {
    throw new Error("StatBlockWindowsProvider is missing.");
  }
  return context;
};

export const useStatBlockWindowActions = (): StatBlockWindowActions =>
  useStatBlockWindowsContext().actions;

const WINDOW_WIDTH = 460;
const CASCADE_OFFSET = 32;

const initialRect = (index: number) => ({
  x: Math.max(
    0,
    window.innerWidth / 2 - WINDOW_WIDTH / 2 + (index % 6) * CASCADE_OFFSET,
  ),
  y: Math.max(0, window.innerHeight * 0.1 + (index % 6) * CASCADE_OFFSET),
  width: WINDOW_WIDTH,
  height: window.innerHeight * 0.7,
});

/** The DM's open stat block windows. */
export const StatBlockWindows = (): React.ReactElement | null => {
  const role = useViewerRole();
  const { windows, actions } = useStatBlockWindowsContext();

  if (role !== "DM") return null;

  return (
    <>
      {windows.map((window) => (
        <DraggableWindow
          key={window.uid}
          initialRect={initialRect(window.slot)}
          headerContent={
            <ErrorBoundary fallback="Stat Block">
              <React.Suspense fallback="Stat Block">
                <MonsterName uid={window.uid} />
              </React.Suspense>
            </ErrorBoundary>
          }
          onMouseDown={() => actions.open(window.uid)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") actions.close(window.uid);
          }}
          close={() => actions.close(window.uid)}
          bodyContent={
            <AddToTokenBagContextMenu
              source={{ type: "monster", uid: window.uid }}
            >
              <div className="h-full overflow-y-auto bg-stat-block">
                <ErrorBoundary
                  fallback={
                    <p className="p-4 text-sm text-destructive">
                      The stat block could not be loaded.
                    </p>
                  }
                >
                  <React.Suspense
                    fallback={
                      <p className="p-4 text-sm text-muted-foreground">
                        Loading…
                      </p>
                    }
                  >
                    <MonsterStatBlock uid={window.uid} />
                  </React.Suspense>
                </ErrorBoundary>
              </div>
            </AddToTokenBagContextMenu>
          }
        />
      ))}
    </>
  );
};
