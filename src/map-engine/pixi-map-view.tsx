import * as React from "react";
import { graphql } from "react-relay";
import { useFragment } from "relay-hooks";
import { useAccessToken } from "../hooks/use-access-token";
import { IsDungeonMasterContext } from "../is-dungeon-master-context";
import type { MapControlInterface } from "../map-view";
import type { MapTool } from "../map-tools/map-tool";
import { MapEngine } from "./map-engine";
import type { pixiMapView_MapFragment$key } from "./__generated__/pixiMapView_MapFragment.graphql";

const PixiMapViewFragment = graphql`
  fragment pixiMapView_MapFragment on Map {
    id
    mapImageUrl
    mapImage {
      width
      height
      version
      tiles {
        baseUrl
        tileSize
        overlap
        minLevel
        maxLevel
        format
      }
    }
    fogProgressImageUrl
    fogLiveImageUrl
  }
`;

export const PixiMapView = (props: {
  map: pixiMapView_MapFragment$key;
  controlRef?: React.MutableRefObject<MapControlInterface | null>;
  activeTool: MapTool | null;
  fogOpacity: number;
}): React.ReactElement => {
  const map = useFragment(PixiMapViewFragment, props.map);
  const accessToken = useAccessToken();
  const isDungeonMaster = React.useContext(IsDungeonMasterContext);
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const [engine, setEngine] = React.useState<MapEngine | null>(null);

  React.useEffect(() => {
    const engine = new MapEngine(hostRef.current!, {
      authorization: accessToken,
    });
    setEngine(engine);
    return () => engine.destroy();
  }, [accessToken]);

  const { mapImage } = map;
  // Relay keeps the identity of unchanged objects across updates.
  const tileSource = React.useMemo(
    () =>
      mapImage?.tiles
        ? { ...mapImage.tiles, width: mapImage.width, height: mapImage.height }
        : null,
    [mapImage],
  );

  React.useEffect(() => {
    engine?.setMapImage({
      mapId: map.id,
      size: mapImage
        ? { width: mapImage.width, height: mapImage.height }
        : null,
      version: mapImage?.version ?? null,
      url: map.mapImageUrl,
      tiles: tileSource,
    });
  }, [engine, map.id, map.mapImageUrl, mapImage, tileSource]);

  const fogUrl =
    (isDungeonMaster ? map.fogProgressImageUrl : null) ??
    map.fogLiveImageUrl ??
    null;

  React.useEffect(() => {
    engine?.setFog({ url: fogUrl, opacity: props.fogOpacity });
  }, [engine, fogUrl, props.fogOpacity]);

  React.useEffect(() => {
    if (!props.controlRef || !engine) {
      return;
    }
    const controlRef = props.controlRef;
    controlRef.current = {
      controls: {
        center: () => engine.center(),
        zoomIn: () => engine.zoomIn(),
        zoomOut: () => engine.zoomOut(),
      },
      getContext: () => null,
    };
    return () => {
      controlRef.current = null;
    };
  }, [engine, props.controlRef]);

  return (
    <div
      ref={hostRef}
      style={{ height: "100%", overflow: "hidden", touchAction: "none" }}
    />
  );
};
