import * as React from "react";
import {
  graphql,
  RelayEnvironmentProvider,
  useMutation,
  usePreloadedQuery,
  type PreloadedQuery,
} from "react-relay";
import { Socket as IOSocket } from "socket.io-client";
import { useSocketAuthentication } from "./authenticated-app-shell";
import { ErrorBoundary } from "./error-boundary";
import { AccessTokenProvider } from "./hooks/use-access-token";
import { useStaticRef } from "./hooks/use-static-ref";
import { useWindowDimensions } from "./hooks/use-window-dimensions";
import { PixiMapView } from "./map-engine/pixi-map-view";
import { PcAuthenticationGate } from "./pc-authentication-gate";
import { createEnvironment } from "./relay-environment";
import { useLiveQueryReference } from "./relay-utilities";
import { useSocket } from "./socket";
import { SplashScreen } from "./splash-screen";
import type { displayArea_ActiveMapQuery } from "./__generated__/displayArea_ActiveMapQuery.graphql";
import type { displayArea_DisplayConnectMutation } from "./__generated__/displayArea_DisplayConnectMutation.graphql";

const ActiveMapQuery = graphql`
  query displayArea_ActiveMapQuery @live {
    activeMap {
      id
      displayView {
        x
        y
        width
        height
      }
      ...pixiMapView_MapFragment
    }
  }
`;

const DisplayConnectMutation = graphql`
  mutation displayArea_DisplayConnectMutation($input: DisplayConnectInput!) {
    displayConnect(input: $input)
  }
`;

/** Tells the DM that this screen is a display, and its size. */
const useDisplayConnection = () => {
  const [displayConnect] = useMutation<displayArea_DisplayConnectMutation>(
    DisplayConnectMutation,
  );
  const { width, height } = useWindowDimensions();
  React.useEffect(() => {
    displayConnect({ variables: { input: { width, height } } });
  }, [displayConnect, width, height]);
};

const DisplayMap = (): React.ReactElement => {
  useDisplayConnection();
  // Refetched when the tab becomes visible, as the connection may have been dropped meanwhile.
  const [fetchKey, setFetchKey] = React.useState(0);
  const [queryReference] = useLiveQueryReference<displayArea_ActiveMapQuery>(
    ActiveMapQuery,
    {},
    { fetchKey },
  );

  React.useEffect(() => {
    const listener = () => {
      if (document.hidden === false) {
        setFetchKey((fetchKey) => fetchKey + 1);
      }
    };
    document.addEventListener("visibilitychange", listener, false);
    return () => document.removeEventListener("visibilitychange", listener);
  }, []);

  return queryReference ? (
    <DisplayMapContent queryReference={queryReference} />
  ) : (
    <SplashScreen text="Loading..." />
  );
};

const DisplayMapContent = (props: {
  queryReference: PreloadedQuery<displayArea_ActiveMapQuery>;
}): React.ReactElement => {
  const { activeMap } = usePreloadedQuery<displayArea_ActiveMapQuery>(
    ActiveMapQuery,
    props.queryReference,
  );

  if (!activeMap) {
    return <SplashScreen text="Ready." />;
  }

  return (
    <div className="h-screen cursor-none bg-black">
      <PixiMapView
        map={activeMap}
        activeTool={null}
        fogOpacity={1}
        isInteractive={false}
        framedArea={activeMap.displayView}
      />
    </div>
  );
};

/** A table display: no chat, no user, and it doesn't disconnect other tabs. */
const DisplayShell = (props: {
  socket: IOSocket;
  password: string;
  children: React.ReactNode;
}): React.ReactElement => {
  const relayEnvironment = useStaticRef(() => createEnvironment(props.socket));
  const connectionMode = useSocketAuthentication(
    props.socket,
    props.password,
    "Player",
    { isExclusiveTab: false },
  );

  if (connectionMode !== "authenticated") {
    return <SplashScreen text={connectionMode} />;
  }

  return (
    <AccessTokenProvider value={props.password}>
      <RelayEnvironmentProvider environment={relayEnvironment}>
        <ErrorBoundary fallback={<SplashScreen text="Something went wrong." />}>
          <React.Suspense fallback={<SplashScreen text="Loading..." />}>
            {props.children}
          </React.Suspense>
        </ErrorBoundary>
      </RelayEnvironmentProvider>
    </AccessTokenProvider>
  );
};

const ConnectedDisplay = (props: { password: string }): React.ReactElement => {
  const socket = useSocket();
  return (
    <DisplayShell socket={socket} password={props.password}>
      <DisplayMap />
    </DisplayShell>
  );
};

export const DisplayArea = (props: {
  password: string | null;
}): React.ReactElement => (
  <PcAuthenticationGate password={props.password}>
    {({ password }) => <ConnectedDisplay password={password} />}
  </PcAuthenticationGate>
);
