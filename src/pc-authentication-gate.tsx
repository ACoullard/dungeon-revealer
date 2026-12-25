import * as React from "react";
import useAsyncEffect from "@n1ru4l/use-async-effect";
import { SplashScreen } from "./splash-screen";
import { AuthenticationScreen } from "./authentication-screen";
import { ApiFetch, fetchApi } from "./dm-area/fetch-context";
import { usePersistedState } from "./hooks/use-persisted-state";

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

type AuthResponse = { data: { role: string | null } };

/** Asks for the player password if needed, then renders its children with it. */
export const PcAuthenticationGate = (props: {
  /** From the query parameters; has priority over the stored password. */
  password: string | null;
  children: (auth: { password: string; fetch: ApiFetch }) => React.ReactNode;
}): React.ReactNode => {
  const [pcPassword, setPcPassword] = usePcPassword();
  const initialPcPassword = React.useRef(pcPassword);
  let usedPassword = pcPassword;
  if (pcPassword === initialPcPassword.current && props.password) {
    usedPassword = props.password;
  }

  const [mode, setMode] = React.useState<"LOADING" | "AUTHENTICATE" | "READY">(
    "LOADING",
  );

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
      const result = (yield localFetch("/auth").then((res) =>
        res.json(),
      )) as AuthResponse;
      setMode(result.data.role ? "READY" : "AUTHENTICATE");
    },
    [localFetch],
  );

  switch (mode) {
    case "LOADING":
      return <SplashScreen text="Loading..." />;
    case "AUTHENTICATE":
      return (
        <AuthenticationScreen
          requiredRole="PC"
          fetch={localFetch}
          onAuthenticate={setPcPassword}
        />
      );
    case "READY":
      return props.children({ password: usedPassword, fetch: localFetch });
  }
};
