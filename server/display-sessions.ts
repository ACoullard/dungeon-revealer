import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import * as auth from "./auth";

/** A connected table display and the size of its screen, in CSS pixels. */
export type DisplaySessionRecord = {
  id: string;
  width: number;
  height: number;
};

export type DisplaySessions = ReturnType<typeof createDisplaySessions>;

export const DISPLAYS_LIVE_QUERY_KEY = "Query.displays";

export const createDisplaySessions = () => {
  const sessions = new Map<string, DisplaySessionRecord>();
  return {
    /** Returns whether the display was not connected yet. */
    set: (record: DisplaySessionRecord) => {
      const isNew = !sessions.has(record.id);
      sessions.set(record.id, record);
      return isNew;
    },
    remove: (id: string) => sessions.delete(id),
    getAll: () => Array.from(sessions.values()),
  };
};

type DisplayDependencies = auth.SessionDependency & {
  displaySessions: DisplaySessions;
  liveQueryStore: Pick<InMemoryLiveQueryStore, "invalidate">;
};

/** Registers the viewer's socket as a display, or updates its screen size. */
export const connectDisplay = async (
  deps: DisplayDependencies & {
    socket: {
      id: string;
      once: (event: "disconnect", listener: () => void) => unknown;
    };
  },
  params: { width: number; height: number },
) => {
  auth.requireAuth(deps);
  if (!(params.width > 0 && params.height > 0)) {
    throw new Error("The display must have a positive size.");
  }
  const id = deps.socket.id;
  const isNew = deps.displaySessions.set({ id, ...params });
  if (isNew) {
    deps.socket.once("disconnect", () => {
      if (deps.displaySessions.remove(id)) {
        void deps.liveQueryStore.invalidate(DISPLAYS_LIVE_QUERY_KEY);
      }
    });
  }
  await deps.liveQueryStore.invalidate(DISPLAYS_LIVE_QUERY_KEY);
};

export const getDisplays = (deps: DisplayDependencies) => {
  auth.requireAdmin(deps);
  return deps.displaySessions.getAll();
};
