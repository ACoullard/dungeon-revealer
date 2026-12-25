import { EventEmitter } from "events";
import { describe, expect, it } from "vitest";
import { graphql } from "graphql";
import { schema } from "./graphql";
import type { ViewerRole } from "./auth";
import {
  connectDisplay,
  createDisplaySessions,
  DISPLAYS_LIVE_QUERY_KEY,
} from "./display-sessions";

const createDeps = (role: ViewerRole = "user") => {
  const invalidated: Array<string> = [];
  const socket = Object.assign(new EventEmitter(), { id: "socket-1" });
  return {
    session: { id: "socket-1", role },
    socket,
    displaySessions: createDisplaySessions(),
    liveQueryStore: {
      invalidate: async (keys: string | Array<string>) => {
        invalidated.push(...(typeof keys === "string" ? [keys] : keys));
      },
    },
    invalidated,
  };
};

describe("connectDisplay", () => {
  it("registers the display and updates its size", async () => {
    const deps = createDeps();
    await connectDisplay(deps, { width: 1920, height: 1080 });
    await connectDisplay(deps, { width: 1080, height: 1920 });

    expect(deps.displaySessions.getAll()).toEqual([
      { id: "socket-1", width: 1080, height: 1920 },
    ]);
    expect(deps.invalidated).toEqual([
      DISPLAYS_LIVE_QUERY_KEY,
      DISPLAYS_LIVE_QUERY_KEY,
    ]);
  });

  it("removes the display once its socket disconnects", async () => {
    const deps = createDeps();
    await connectDisplay(deps, { width: 1920, height: 1080 });
    await connectDisplay(deps, { width: 1280, height: 720 });
    deps.invalidated.length = 0;

    deps.socket.emit("disconnect");

    expect(deps.displaySessions.getAll()).toEqual([]);
    expect(deps.invalidated).toEqual([DISPLAYS_LIVE_QUERY_KEY]);
    expect(deps.socket.listenerCount("disconnect")).toBe(0);
  });

  it("requires authentication and a positive size", async () => {
    await expect(
      connectDisplay(createDeps("unauthenticated"), { width: 10, height: 10 }),
    ).rejects.toThrow();
    await expect(
      connectDisplay(createDeps(), { width: 0, height: 10 }),
    ).rejects.toThrow();
  });
});

describe("Query.displays", () => {
  const queryDisplays = async (role: ViewerRole) => {
    const deps = createDeps(role);
    deps.displaySessions.set({ id: "tv", width: 1920, height: 1080 });
    return graphql({
      schema,
      source: `{ displays { id width height } }`,
      contextValue: { ...deps, session: { id: "viewer", role } },
    });
  };

  it("lists the displays for the DM", async () => {
    const result = await queryDisplays("admin");
    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      displays: [{ id: "tv", width: 1920, height: 1080 }],
    });
  });

  it("is not available to players", async () => {
    const result = await queryDisplays("user");
    expect(result.errors?.[0]?.message).toBe("Insufficient permissions.");
  });
});
