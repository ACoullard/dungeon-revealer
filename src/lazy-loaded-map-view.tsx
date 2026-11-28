import * as React from "react";
import type { MapView } from "./map-view";
import type { PixiMapView } from "./map-engine/pixi-map-view";
import { getMapRenderer } from "./map-engine/renderer-flag";

const ThreeMapView = React.lazy<typeof MapView>(() =>
  import("./map-view").then((mod) => ({ default: mod.MapView })),
);

const LazyPixiMapView = React.lazy<typeof PixiMapView>(() =>
  import("./map-engine/pixi-map-view").then((mod) => ({
    default: mod.PixiMapView,
  })),
);

type Props = React.ComponentProps<typeof MapView> &
  React.ComponentProps<typeof PixiMapView>;

export const LazyLoadedMapView = (props: Props): React.ReactElement => {
  const [renderer] = React.useState(getMapRenderer);
  return renderer === "pixi" ? (
    <LazyPixiMapView {...props} />
  ) : (
    <ThreeMapView {...props} />
  );
};
