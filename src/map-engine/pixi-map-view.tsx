import * as React from "react";
import { graphql } from "react-relay";
import { useFragment } from "relay-hooks";
import { useAccessToken } from "../hooks/use-access-token";
import { IsDungeonMasterContext } from "../is-dungeon-master-context";
import type { MapTool } from "../map-tools/map-tool";
import {
  AreaSelectContext,
  AreaSelectMapTool,
} from "../map-tools/area-select-map-tool";
import { BrushMapTool, BrushToolContext } from "../map-tools/brush-map-tool";
import { ConfigureGridMapToolContext } from "../map-tools/configure-grid-map-tool";
import type { MapControlInterface } from "./map-control";
import { MapEngine } from "./map-engine";
import type { EngineTool } from "./tools";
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

const PAN_TOOL: EngineTool = { type: "pan" };

/** Translates the DM's tool selection and settings into an engine tool. */
const useEngineTool = (activeTool: MapTool | null): EngineTool => {
  // The tool contexts are only provided in the DM area.
  const brush = React.useContext(BrushToolContext) ?? null;
  const areaSelect = React.useContext(AreaSelectContext) ?? null;
  const grid = React.useContext(ConfigureGridMapToolContext) ?? null;

  const fogMode = brush?.state.fogMode;
  const brushShape = brush?.state.brushShape;
  const brushSize = brush?.state.brushSize;
  const snapToGrid = areaSelect?.state.snapToGrid ?? false;
  const gridState = grid?.state ?? null;

  return React.useMemo(() => {
    if (fogMode === undefined || brushShape === undefined || !brushSize) {
      return PAN_TOOL;
    }
    switch (activeTool?.id) {
      case BrushMapTool.id:
        return {
          type: "brush",
          mode: fogMode,
          shape: brushShape,
          getSize: () => brushSize.get(),
        };
      case AreaSelectMapTool.id:
        return {
          type: "area",
          mode: fogMode,
          snap: snapToGrid ? gridState : null,
        };
      default:
        return PAN_TOOL;
    }
  }, [activeTool, fogMode, brushShape, brushSize, snapToGrid, gridState]);
};

export const PixiMapView = (props: {
  map: pixiMapView_MapFragment$key;
  controlRef?: React.MutableRefObject<MapControlInterface | null>;
  activeTool: MapTool | null;
  fogOpacity: number;
  /** Called with the encoded fog after the DM edits it with a tool. */
  onFogChange?: (fogImage: Blob) => void;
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

  // The DM edits the fog locally, so their saves must not reload it; only switching maps does.
  const currentDmFogUrl =
    map.fogProgressImageUrl ?? map.fogLiveImageUrl ?? null;
  const [dmFog, setDmFog] = React.useState({
    mapId: map.id,
    url: currentDmFogUrl,
  });
  if (dmFog.mapId !== map.id) {
    setDmFog({ mapId: map.id, url: currentDmFogUrl });
  }
  const dmFogUrl = dmFog.mapId === map.id ? dmFog.url : currentDmFogUrl;
  const fogUrl = isDungeonMaster ? dmFogUrl : (map.fogLiveImageUrl ?? null);

  React.useEffect(() => {
    engine?.setFog({ url: fogUrl, opacity: props.fogOpacity });
  }, [engine, fogUrl, props.fogOpacity]);

  const { onFogChange } = props;
  React.useEffect(() => {
    engine?.setFogChangeListener(onFogChange ?? null);
  }, [engine, onFogChange]);

  const tool = useEngineTool(isDungeonMaster ? props.activeTool : null);
  React.useEffect(() => {
    engine?.setTool(tool);
  }, [engine, tool]);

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
      fog: {
        fill: (mode) => engine.fillFog(mode),
        exportImage: () => engine.exportFog(),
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
