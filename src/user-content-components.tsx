import * as React from "react";

const Box = (props: { children?: React.ReactNode }) => (
  <div className="rounded-sm border p-2">{props.children}</div>
);

const BoxRow = (props: { children?: React.ReactNode }) => (
  <div className="flex">{props.children}</div>
);

const BoxColumn = (props: { size?: string; children?: React.ReactNode }) => (
  <div style={{ flex: Number(props.size) || 1 }}>{props.children}</div>
);

type ReactComponent = React.ComponentType<any>;

type Config = {
  [name: string]:
    | ReactComponent
    | {
        Component: ReactComponent;
        allowedAttributes: Array<string>;
      };
};

/**
 * These components can be used in chat messages.
 */
export const chatMessageComponents: Config = {
  Box,
  BoxRow,
  BoxColumn,
};
