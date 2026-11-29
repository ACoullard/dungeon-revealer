import type { SocketSessionRecord } from "./socket-session-store";

export type ViewerRole = "unauthenticated" | "admin" | "user";

export type SessionDependency = { session: SocketSessionRecord };

export const requireAdmin = ({ session }: SessionDependency) => {
  if (session.role !== "admin") {
    throw new Error("Insufficient permissions.");
  }
};

export const requireAuth = ({ session }: SessionDependency) => {
  if (session.role === "unauthenticated") {
    throw new Error("Unauthenticated access.");
  }
};
