import * as React from "react";
import {
  graphql,
  useFragment,
  useMutation,
  useSubscription,
} from "react-relay";
import { useAccessToken } from "../hooks/use-access-token";
import { IsDungeonMasterContext } from "../is-dungeon-master-context";
import { useShowContextMenu } from "../map-context-menu";
import type { MapTool } from "../map-tools/map-tool";
import {
  AreaSelectContext,
  AreaSelectMapTool,
} from "../map-tools/area-select-map-tool";
import { BrushMapTool, BrushToolContext } from "../map-tools/brush-map-tool";
import {
  ConfigureGridMapTool,
  ConfigureGridMapToolContext,
} from "../map-tools/configure-grid-map-tool";
import {
  MarkAreaMapTool,
  MarkAreaToolContext,
} from "../map-tools/mark-area-map-tool";
import {
  TokenMarkerContext,
  TokenMarkerMapTool,
} from "../map-tools/token-marker-map-tool";
import { useTokenStampTool } from "../map-tools/token-stamp";
import {
  useTokenSelectionActions,
  useTokenSelectionIds,
} from "../shared-token-state";
import {
  UpdateTokenContext,
  useApplyTokenChangesLocally,
} from "../update-token-context";
import type { MapControlInterface } from "./map-control";
import { MapEngine, MapEngineEvents, Rect, Vector2D } from "./map-engine";
import type { TokenData } from "./token-layer";
import type { EngineTool } from "./tools";
import type { pixiMapView_MapFragment$key } from "./__generated__/pixiMapView_MapFragment.graphql";
import type { pixiMapViewMapTokenAddManyMutation } from "./__generated__/pixiMapViewMapTokenAddManyMutation.graphql";
import type { pixiMapViewMapTokenMoveManyMutation } from "./__generated__/pixiMapViewMapTokenMoveManyMutation.graphql";
import type { pixiMapViewMapPingSubscription } from "./__generated__/pixiMapViewMapPingSubscription.graphql";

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
    grid {
      color
      offsetX
      offsetY
      columnWidth
      columnHeight
    }
    showGrid
    showGridToPlayers
    tokens {
      id
      x
      y
      radius
      rotation
      color
      label
      isLocked
      isMovableByPlayers
      isVisibleForPlayers
      tokenImage {
        url
      }
    }
  }
`;

const MapTokenAddManyMutation = graphql`
  mutation pixiMapViewMapTokenAddManyMutation($input: MapTokenAddManyInput!) {
    mapTokenAddMany(input: $input)
  }
`;

const MapTokenMoveManyMutation = graphql`
  mutation pixiMapViewMapTokenMoveManyMutation($input: MapTokenMoveManyInput!) {
    mapTokenMoveMany(input: $input)
  }
`;

const MapPingSubscription = graphql`
  subscription pixiMapViewMapPingSubscription($mapId: ID!) {
    mapPing(mapId: $mapId) {
      id
      x
      y
    }
  }
`;

const PAN_TOOL: EngineTool = { type: "pan" };

const noOutlines: ReadonlyArray<Rect> = [];

/** Size of token labels without a grid, in image pixels. */
const DEFAULT_COLUMN_WIDTH = 150;

/** Translates the DM's tool selection and settings into an engine tool. */
const useEngineTool = (
  activeTool: MapTool | null,
  mapId: string,
): EngineTool => {
  // The tool contexts are only provided in the DM area.
  const brush = React.useContext(BrushToolContext);
  const areaSelect = React.useContext(AreaSelectContext);
  const grid = React.useContext(ConfigureGridMapToolContext);
  const tokenMarker = React.useContext(TokenMarkerContext);
  const markArea = React.useContext(MarkAreaToolContext);
  const [addTokens] = useMutation<pixiMapViewMapTokenAddManyMutation>(
    MapTokenAddManyMutation,
  );

  const fogMode = brush?.state.fogMode;
  const brushShape = brush?.state.brushShape;
  const brushSize = brush?.state.brushSize;
  const snapToGrid = areaSelect?.state.snapToGrid ?? false;
  const gridState = grid?.state ?? null;
  const tokenMarkerState = tokenMarker?.state ?? null;
  const setTokenMarkerState = tokenMarker?.setState;
  const setGridState = grid?.setState;
  const onMarkArea = markArea?.onMarkArea;

  return React.useMemo((): EngineTool => {
    switch (activeTool?.id) {
      case BrushMapTool.id:
        return fogMode && brushShape && brushSize !== undefined
          ? {
              type: "brush",
              mode: fogMode,
              shape: brushShape,
              size: brushSize,
            }
          : PAN_TOOL;
      case AreaSelectMapTool.id:
        return fogMode
          ? { type: "area", mode: fogMode, snap: snapToGrid ? gridState : null }
          : PAN_TOOL;
      case TokenMarkerMapTool.id: {
        if (!tokenMarkerState || !setTokenMarkerState) {
          return PAN_TOOL;
        }
        const state = tokenMarkerState;
        return {
          type: "token",
          color: state.tokenColor,
          radius: state.tokenRadius,
          onPlace: ([x, y]) => {
            const text = state.includeTokenText ? state.tokenText : "";
            const label = state.includeTokenCounter
              ? `${text} ${state.tokenCounter}`
              : text;
            if (state.includeTokenCounter) {
              setTokenMarkerState((state) => ({
                ...state,
                tokenCounter: state.tokenCounter + 1,
              }));
            }
            addTokens({
              variables: {
                input: {
                  mapId,
                  tokens: [
                    {
                      color: state.tokenColor,
                      radius: state.tokenRadius,
                      x,
                      y,
                      label: label.trim(),
                    },
                  ],
                },
              },
            });
          },
        };
      }
      case MarkAreaMapTool.id:
        return onMarkArea ? { type: "mark", onMark: onMarkArea } : PAN_TOOL;
      case ConfigureGridMapTool.id:
        return gridState && setGridState
          ? { type: "grid", grid: gridState, onChange: setGridState }
          : PAN_TOOL;
      default:
        return PAN_TOOL;
    }
  }, [
    activeTool,
    mapId,
    fogMode,
    brushShape,
    brushSize,
    snapToGrid,
    gridState,
    tokenMarkerState,
    setTokenMarkerState,
    setGridState,
    onMarkArea,
    addTokens,
  ]);
};

export const PixiMapView = (props: {
  map: pixiMapView_MapFragment$key;
  controlRef?: React.MutableRefObject<MapControlInterface | null>;
  activeTool: MapTool | null;
  fogOpacity: number;
  /** Called with the encoded fog after the DM edits it with a tool. */
  onFogChange?: (fogImage: Blob) => void;
  /** `false` ignores all input; defaults to `true`. */
  isInteractive?: boolean;
  /** For a non-interactive view: the area to show, `null` for the whole map. */
  framedArea?: Rect | null;
  /** Areas outlined on the map, e.g. what table displays show. */
  displayOutlines?: ReadonlyArray<Rect>;
}): React.ReactElement => {
  const map = useFragment(PixiMapViewFragment, props.map);
  const accessToken = useAccessToken();
  const isDungeonMaster = React.useContext(IsDungeonMasterContext);
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const [engine, setEngine] = React.useState<MapEngine | null>(null);

  const isInteractive = props.isInteractive ?? true;
  React.useEffect(() => {
    const engine = new MapEngine(hostRef.current!, {
      authorization: accessToken,
      isInteractive,
    });
    setEngine(engine);
    return () => engine.destroy();
  }, [accessToken, isInteractive]);

  // Before the map image, so a new map starts at its own framed area.
  const { framedArea } = props;
  React.useEffect(() => {
    if (framedArea !== undefined) {
      engine?.frameArea(framedArea);
    }
  }, [engine, framedArea]);

  const displayOutlines = props.displayOutlines ?? noOutlines;
  React.useEffect(() => {
    engine?.setDisplayOutlines(displayOutlines);
  }, [engine, displayOutlines]);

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

  const selectedTokenIds = useTokenSelectionIds();
  const columnWidth = map.grid?.columnWidth ?? DEFAULT_COLUMN_WIDTH;
  const tokens = React.useMemo(
    () =>
      map.tokens.map(({ tokenImage, ...token }): TokenData => ({
        ...token,
        imageUrl: tokenImage?.url ?? null,
      })),
    [map.tokens],
  );
  React.useEffect(() => {
    engine?.setTokens(tokens, {
      isDungeonMaster,
      selectedIds: selectedTokenIds,
      labelSize: columnWidth / 4,
    });
  }, [engine, tokens, isDungeonMaster, selectedTokenIds, columnWidth]);

  const visibleGrid =
    map.grid && (isDungeonMaster ? map.showGrid : map.showGridToPlayers)
      ? map.grid
      : null;
  React.useEffect(() => {
    engine?.setGrid(visibleGrid);
  }, [engine, visibleGrid]);

  useSubscription<pixiMapViewMapPingSubscription>(
    React.useMemo(
      () => ({
        subscription: MapPingSubscription,
        variables: { mapId: map.id },
        onNext: (data) => {
          if (data) {
            engine?.showPing([data.mapPing.x, data.mapPing.y]);
          }
        },
      }),
      [engine, map.id],
    ),
  );

  const selection = useTokenSelectionActions();
  const onMarkArea = React.useContext(MarkAreaToolContext)?.onMarkArea;
  const showContextMenu = useShowContextMenu();
  const updateToken = React.useContext(UpdateTokenContext);
  const applyTokenChangesLocally = useApplyTokenChangesLocally();
  const [moveTokens] = useMutation<pixiMapViewMapTokenMoveManyMutation>(
    MapTokenMoveManyMutation,
  );
  const { onFogChange } = props;
  React.useEffect(() => {
    if (!engine) {
      return;
    }
    const toPosition = ([x, y]: Vector2D) => ({ x, y });
    const events: MapEngineEvents = {
      onFogChange,
      onMapPointerDown: () => selection?.clear(),
      onMapContextMenu: (client, image) =>
        showContextMenu({
          clientPosition: toPosition(client),
          imagePosition: toPosition(image),
          target: null,
        }),
      onTokenSelect: (id, toggle) =>
        toggle ? selection?.toggle(id) : selection?.select(id),
      onTokenBoxSelect: selection
        ? (ids, isAdditive) =>
            isAdditive ? selection.addMany(ids) : selection.selectMany(ids)
        : undefined,
      onTokenContextMenu: (id, client, image) =>
        showContextMenu({
          clientPosition: toPosition(client),
          imagePosition: toPosition(image),
          target: { type: "token", id },
        }),
      onTokensMove: (positions) => {
        for (const { id, x, y } of positions) {
          applyTokenChangesLocally(id, { x, y });
        }
        // Players only drag single tokens, and only the DM may batch moves.
        if (positions.length === 1) {
          const [{ id, x, y }] = positions;
          updateToken(id, { x, y });
        } else {
          moveTokens({
            variables: { input: { mapId: map.id, tokens: positions } },
          });
        }
      },
      // Everyone can mark a token by holding it; players can also mark the map.
      onTokenHold: (_, position) => onMarkArea?.(position),
      onMapHold: isDungeonMaster
        ? undefined
        : (position) => onMarkArea?.(position),
    };
    engine.setEventHandlers(events);
  }, [
    engine,
    onFogChange,
    selection,
    showContextMenu,
    updateToken,
    applyTokenChangesLocally,
    moveTokens,
    map.id,
    onMarkArea,
    isDungeonMaster,
  ]);

  const selectedTool = useEngineTool(
    isDungeonMaster ? props.activeTool : null,
    map.id,
  );
  const stampTool = useTokenStampTool(map.id, map.grid?.columnWidth ?? null);
  const tool = (isDungeonMaster ? stampTool : null) ?? selectedTool;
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
      exportImage: () => engine.exportImage(),
      clientToImage: (point) => engine.clientToImage(point),
      getPointerPosition: () => engine.getPointerPosition(),
      getViewCenter: () => engine.getViewCenter(),
      getVisibleArea: () => engine.getVisibleArea(),
    };
    return () => {
      controlRef.current = null;
    };
  }, [engine, props.controlRef]);

  return (
    <div
      ref={hostRef}
      style={{ height: "100%", overflow: "hidden", touchAction: "none" }}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
};
