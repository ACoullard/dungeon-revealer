import * as React from "react";
import type { PixiMapView } from "./map-engine/pixi-map-view";

export const LazyLoadedMapView = React.lazy<typeof PixiMapView>(() =>
  import("./map-engine/pixi-map-view").then((mod) => ({
    default: mod.PixiMapView,
  })),
);
