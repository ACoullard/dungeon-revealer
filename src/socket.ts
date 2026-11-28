import { io } from "socket.io-client";
import { useEffect, useState } from "react";
import { buildApiUrl, getPublicHost } from "./public-url";

/** A websocket that is connected while the component is mounted. */
export const useSocket = () => {
  const [socket] = useState(() =>
    io(getPublicHost(), {
      path: buildApiUrl("/socket.io"),
      autoConnect: false,
    }),
  );

  useEffect(() => {
    socket.connect();
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return socket;
};
