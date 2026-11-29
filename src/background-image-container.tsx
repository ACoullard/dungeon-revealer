import * as React from "react";
import { buildUrl } from "./public-url";

export const BackgroundImageContainer = (props: {
  children: React.ReactNode;
}): React.ReactElement => (
  <div
    className="flex h-screen w-screen items-center justify-center bg-cover bg-fixed bg-center bg-no-repeat"
    style={{
      backgroundImage: `url("${buildUrl("/images/DungeonEntranceMedium.jpg")}")`,
    }}
  >
    <div className="min-h-[40vh] w-full max-w-lg px-8">{props.children}</div>
  </div>
);
