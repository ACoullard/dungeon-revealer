import React, { useContext } from "react";
import { buildApiUrl } from "../public-url";

/** Requests an API path, authorized with the password. */
export const fetchApi = (
  password: string | null,
  path: string,
  init: RequestInit = {},
) => {
  const headers = new Headers(init.headers);
  if (password) {
    headers.set("Authorization", `Bearer ${password}`);
  }
  return fetch(buildApiUrl(path), { ...init, headers });
};

export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>;

export const FetchContext = React.createContext<ApiFetch>((path, init) =>
  fetchApi(null, path, init),
);

/**
 * inject fetch with authorization headers into the component tree
 */
export const useFetch = () => useContext(FetchContext);
