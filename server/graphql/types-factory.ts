import { createTypesFactory } from "gqtx";
import type { Socket as IOSocket, Server as IOServer } from "socket.io";
import type { ChatPubSubConfig, createChat } from "../chat";
import type { createUser, UserPubSubConfig } from "../user";
import type { PubSub } from "@graphql-yoga/subscription";
import type { TokenImageUploadRegister } from "../token-image-lib";
import type { MapImageUploadRegister, MapPubSubConfig } from "../map-lib";
import type { NotesPubSubConfig } from "../notes-lib";
import type { SocketSessionRecord } from "../socket-session-store";
import type { DatabaseSync } from "node:sqlite";
import type { InMemoryLiveQueryStore } from "@n1ru4l/in-memory-live-query-store";
import type { SplashImageState } from "../splash-image-state";
import type { Maps } from "../maps";
import type { Settings } from "../settings";
import type { DisplaySessions } from "../display-sessions";

export type PubSubConfig = MapPubSubConfig &
  UserPubSubConfig &
  NotesPubSubConfig &
  ChatPubSubConfig;

export type GraphQLContextType = {
  chat: ReturnType<typeof createChat>;
  user: ReturnType<typeof createUser>;
  db: DatabaseSync;
  session: SocketSessionRecord;
  liveQueryStore: InMemoryLiveQueryStore;
  splashImageState: SplashImageState;
  socket: IOSocket;
  socketServer: IOServer;
  pubSub: PubSub<PubSubConfig>;
  publicUrl: string;
  tokenImageUploadRegister: TokenImageUploadRegister;
  mapImageUploadRegister: MapImageUploadRegister;
  fileStoragePath: string;
  maps: Maps;
  settings: Settings;
  displaySessions: DisplaySessions;
};

export const t = createTypesFactory<GraphQLContextType>();
