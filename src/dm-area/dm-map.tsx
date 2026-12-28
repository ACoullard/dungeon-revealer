import * as React from "react";
import { z } from "zod";
import {
  graphql,
  useFragment,
  useMutation,
  type PreloadedQuery,
} from "react-relay";
import { toast } from "sonner";
import { animated, to } from "@react-spring/web";
import {
  BookMarked,
  Backpack,
  BookOpen,
  Check,
  Circle,
  Clipboard,
  Crop,
  Crosshair,
  Droplet,
  Eye,
  EyeOff,
  ImageIcon,
  LayoutGrid,
  MapIcon,
  Monitor,
  Move,
  Pause,
  PenTool,
  Radio,
  Send,
  Settings,
  Square,
  Stamp,
  Target,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { NumberInput } from "@/components/number-input";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLogo,
  ToolbarSeparator,
  ToolbarStatus,
} from "../toolbar";
import { DragPanZoomMapTool, MapTool } from "../map-tools/map-tool";
import { useRequiredContext } from "../hooks/use-required-context";
import {
  BrushMapTool,
  BrushToolContext,
  BrushToolContextProvider,
} from "../map-tools/brush-map-tool";
import {
  MarkAreaMapTool,
  MarkAreaToolContext,
} from "../map-tools/mark-area-map-tool";
import {
  ConfigureGridMapTool,
  ConfigureGridMapToolContext,
  ConfigureMapToolState,
} from "../map-tools/configure-grid-map-tool";
import type { MapControlInterface } from "../map-engine/map-control";
import { BrushShape, FogMode } from "../canvas-draw-utilities";
import {
  AreaSelectContext,
  AreaSelectContextProvider,
  AreaSelectMapTool,
} from "../map-tools/area-select-map-tool";
import { useAsyncClipboardApi } from "../hooks/use-async-clipboard-api";
import { useConfirmationDialog } from "../hooks/use-confirmation-dialog";
import { useResetState } from "../hooks/use-reset-state";
import { useDebounceCallback } from "../hooks/use-debounce-callback";
import {
  FlatContextProvider,
  ComponentWithPropsTuple,
} from "../flat-context-provider";
import {
  PersistedStateModel,
  usePersistedState,
} from "../hooks/use-persisted-state";
import {
  TokenMarkerContext,
  TokenMarkerContextProvider,
  TokenMarkerMapTool,
} from "../map-tools/token-marker-map-tool";
import { ColorPickerInput } from "../color-picker-input";
import { ContextMenuStoreProvider } from "../map-context-menu";
import { ContextMenuRenderer } from "../map-context-menu-renderer";
import { SharedTokenStateProvider } from "../shared-token-state";
import { SharedTokenMenu } from "../shared-token-menu";
import { dmMap_DMMapFragment$key } from "./__generated__/dmMap_DMMapFragment.graphql";
import { dmMap_ShowGridSettingsPopupMapFragment$key } from "./__generated__/dmMap_ShowGridSettingsPopupMapFragment.graphql";
import { dmMap_ShowGridSettingsPopupGridFragment$key } from "./__generated__/dmMap_ShowGridSettingsPopupGridFragment.graphql";
import { dmMap_GridSettingButton_MapFragment$key } from "./__generated__/dmMap_GridSettingButton_MapFragment.graphql";
import { dmMap_mapUpdateGridMutation } from "./__generated__/dmMap_mapUpdateGridMutation.graphql";
import { dmMap_GridConfigurator_MapFragment$key } from "./__generated__/dmMap_GridConfigurator_MapFragment.graphql";
import { dmMap_MapPingMutation } from "./__generated__/dmMap_MapPingMutation.graphql";
import { TokenChanges, UpdateTokenContext } from "../update-token-context";
import { IsDungeonMasterContext } from "../is-dungeon-master-context";
import { PixiMapView } from "../map-engine/pixi-map-view";
import { ChatPositionContext } from "../authenticated-app-shell";
import { shortcuts, Shortcut } from "../keyboard-shortcuts";
import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from "../map-tools/brush-size";
import { DmMapKeyboardShortcuts } from "./dm-map-keyboard-shortcuts";
import { CompendiumDialog } from "../compendium/compendium-dialog";
import {
  TokenStamp,
  TokenStampContext,
  TokenStampContextValue,
} from "../map-tools/token-stamp";
import { TokenBagContext } from "./token-bag/token-bag-context";
import { TokenBagWindow } from "./token-bag/token-bag-window";
import { TokenBagItemEditorDialog } from "./token-bag/token-bag-item-editor";
import { TokenBagDropTarget } from "./token-bag/token-bag-drop-target";
import { useTableDisplays } from "./table-display";
import type { tableDisplay_DisplaysQuery } from "./__generated__/tableDisplay_DisplaysQuery.graphql";

type ToolMapRecord = {
  name: string;
  icon: React.ReactElement;
  tool: MapTool;
  shortcut: Shortcut;
  MenuComponent: null | (() => React.ReactElement);
};

const BrushSettings = (): React.ReactElement => {
  const { state, setState } = useRequiredContext(BrushToolContext);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="brush-size">Brush size</Label>
          <span className="text-sm text-muted-foreground tabular-nums">
            {state.brushSize}
          </span>
        </div>
        <Slider
          id="brush-size"
          min={MIN_BRUSH_SIZE}
          max={MAX_BRUSH_SIZE}
          step={1}
          value={[state.brushSize]}
          onValueChange={([brushSize]) =>
            setState((state) => ({ ...state, brushSize }))
          }
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label>Brush shape</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          value={state.brushShape}
          onValueChange={(brushShape) => {
            if (
              brushShape === BrushShape.square ||
              brushShape === BrushShape.circle
            ) {
              setState((state) => ({ ...state, brushShape }));
            }
          }}
        >
          <ToggleGroupItem value={BrushShape.square} className="px-3">
            <Square /> Square
          </ToggleGroupItem>
          <ToggleGroupItem value={BrushShape.circle} className="px-3">
            <Circle /> Circle
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
  );
};

const AreaSelectSettings = (): React.ReactElement => {
  const { state, setState } = useRequiredContext(AreaSelectContext);

  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor="snap-to-grid">Snap to grid</Label>
      <Switch
        id="snap-to-grid"
        checked={state.snapToGrid}
        onCheckedChange={(snapToGrid) =>
          setState((state) => ({ ...state, snapToGrid }))
        }
      />
    </div>
  );
};

const ShowGridSettingsPopupMapFragment = graphql`
  fragment dmMap_ShowGridSettingsPopupMapFragment on Map {
    id
    showGrid
    showGridToPlayers
  }
`;

const ShowGridSettingsPopupGridFragment = graphql`
  fragment dmMap_ShowGridSettingsPopupGridFragment on MapGrid {
    offsetX
    offsetY
    columnWidth
    columnHeight
    color
  }
`;

const MapUpdateGridMutation = graphql`
  mutation dmMap_mapUpdateGridMutation($input: MapUpdateGridInput!) {
    mapUpdateGrid(input: $input) {
      __typename
    }
  }
`;

const GridSettings = (props: {
  map: dmMap_ShowGridSettingsPopupMapFragment$key;
  grid: dmMap_ShowGridSettingsPopupGridFragment$key;
  enterConfigureGridMode: () => void;
}): React.ReactElement => {
  const [mapUpdateGrid] = useMutation<dmMap_mapUpdateGridMutation>(
    MapUpdateGridMutation,
  );
  const map = useFragment(ShowGridSettingsPopupMapFragment, props.map);
  const grid = useFragment(ShowGridSettingsPopupGridFragment, props.grid);

  const [gridColor, setGridColor] = useResetState(() => grid.color, []);
  const [showGrid, setShowGrid] = useResetState(map.showGrid, []);
  const [showGridToPlayers, setShowGridToPlayers] = useResetState(
    map.showGridToPlayers,
    [],
  );

  const syncState = useDebounceCallback(() => {
    mapUpdateGrid({
      variables: {
        input: {
          mapId: map.id,
          grid: {
            ...grid,
            color: gridColor,
          },
          showGrid,
          showGridToPlayers,
        },
      },
    });
  }, 300);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Grid Settings</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={props.enterConfigureGridMode}
        >
          <Settings /> Edit Grid
        </Button>
      </div>
      <div className="flex items-center justify-between">
        <Label htmlFor="show-grid-toggle">Show Grid</Label>
        <Switch
          id="show-grid-toggle"
          checked={showGrid}
          onCheckedChange={(checked) => {
            setShowGrid(checked);
            syncState();
          }}
        />
      </div>
      <div className="flex items-center justify-between">
        <Label htmlFor="show-grid-to-players-toggle">
          Show Grid to players
        </Label>
        <Switch
          id="show-grid-to-players-toggle"
          checked={showGridToPlayers}
          onCheckedChange={(checked) => {
            setShowGridToPlayers(checked);
            syncState();
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="grid-color">Color</Label>
        <ColorPickerInput
          id="grid-color"
          color={gridColor}
          onChange={(color) => {
            setGridColor(color);
            syncState();
          }}
        />
      </div>
    </div>
  );
};

const GridSettingButtonMapFragment = graphql`
  fragment dmMap_GridSettingButton_MapFragment on Map {
    ...dmMap_ShowGridSettingsPopupMapFragment
    grid {
      ...dmMap_ShowGridSettingsPopupGridFragment
    }
  }
`;

const GridSettingButton = (props: {
  enterConfigureGridMode: () => void;
  map: dmMap_GridSettingButton_MapFragment$key;
}): React.ReactElement => {
  const map = useFragment(GridSettingButtonMapFragment, props.map);
  const [showMenu, setShowMenu] = React.useState(false);
  const [dialogNode, showDialog] = useConfirmationDialog();

  return (
    <>
      <Popover open={showMenu && map.grid != null} onOpenChange={setShowMenu}>
        <PopoverTrigger asChild>
          <ToolbarButton
            icon={<LayoutGrid />}
            label="Grid"
            onClick={(ev) => {
              if (!map.grid) {
                ev.preventDefault();
                showDialog({
                  header: "Configure Grid",
                  body: "This map currently has no grid data. Do you want to add a grid using the grid configurator?",
                  onConfirm: props.enterConfigureGridMode,
                  confirmButtonText: "Add Grid",
                });
              }
            }}
          />
        </PopoverTrigger>
        {map.grid ? (
          <PopoverContent side="top" align="start" sideOffset={12}>
            <GridSettings
              map={map}
              grid={map.grid}
              enterConfigureGridMode={() => {
                setShowMenu(false);
                props.enterConfigureGridMode();
              }}
            />
          </PopoverContent>
        ) : null}
      </Popover>
      {dialogNode}
    </>
  );
};

const radiusFactors = [0.25, 0.5, 1, 2, 3];

const TokenMarkerSettings = (): React.ReactElement => {
  const { state, setState } = useRequiredContext(TokenMarkerContext);
  const configureGridContext = useRequiredContext(ConfigureGridMapToolContext);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="token-marker-size">Size</Label>
        <NumberInput
          id="token-marker-size"
          min={1}
          step={1}
          value={state.tokenRadius}
          onValueChange={(tokenRadius) =>
            setState((state) => ({ ...state, tokenRadius }))
          }
        />
        <div
          className="flex gap-1"
          role="group"
          aria-label="Size relative to the grid"
        >
          {radiusFactors.map((factor) => (
            <Button
              key={factor}
              variant="outline"
              size="xs"
              className="flex-1"
              onClick={() =>
                setState((state) => ({
                  ...state,
                  tokenRadius:
                    (configureGridContext.state.columnWidth / 2) * factor * 0.9,
                }))
              }
            >
              {factor}x
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="token-marker-color">Color</Label>
        <ColorPickerInput
          id="token-marker-color"
          color={state.tokenColor}
          onChange={(tokenColor) =>
            setState((state) => ({ ...state, tokenColor }))
          }
        />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="token-marker-include-label"
            checked={state.includeTokenText}
            onCheckedChange={(checked) =>
              setState((state) => ({
                ...state,
                includeTokenText: checked === true,
              }))
            }
          />
          <Label htmlFor="token-marker-include-label">Label</Label>
        </div>
        <Input
          aria-label="Label text"
          disabled={!state.includeTokenText}
          value={state.tokenText}
          onChange={(ev) => {
            const tokenText = ev.target.value;
            setState((state) => ({ ...state, tokenText }));
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="token-marker-include-counter"
            checked={state.includeTokenCounter}
            onCheckedChange={(checked) =>
              setState((state) => ({
                ...state,
                includeTokenCounter: checked === true,
              }))
            }
          />
          <Label htmlFor="token-marker-include-counter">Counter</Label>
        </div>
        <NumberInput
          aria-label="Counter value"
          min={0}
          step={1}
          disabled={!state.includeTokenCounter}
          value={state.tokenCounter}
          onValueChange={(tokenCounter) =>
            setState((state) => ({ ...state, tokenCounter }))
          }
        />
      </div>
    </div>
  );
};

const dmTools: Array<ToolMapRecord> = [
  {
    name: "Move",
    icon: <Move />,
    tool: DragPanZoomMapTool,
    shortcut: shortcuts.moveTool,
    MenuComponent: null,
  },
  {
    name: "Brush",
    icon: <PenTool />,
    tool: BrushMapTool,
    shortcut: shortcuts.brushTool,
    MenuComponent: BrushSettings,
  },
  {
    name: "Area",
    icon: <Crop />,
    tool: AreaSelectMapTool,
    shortcut: shortcuts.areaTool,
    MenuComponent: AreaSelectSettings,
  },
  {
    name: "Mark",
    icon: <Crosshair />,
    tool: MarkAreaMapTool,
    shortcut: shortcuts.markTool,
    MenuComponent: null,
  },
  {
    name: "Token",
    icon: <Target />,
    tool: TokenMarkerMapTool,
    shortcut: shortcuts.tokenTool,
    MenuComponent: TokenMarkerSettings,
  },
];

const ActiveDmMapToolModel = z.enum([
  DragPanZoomMapTool.id,
  MarkAreaMapTool.id,
  BrushMapTool.id,
  AreaSelectMapTool.id,
  TokenMarkerMapTool.id,
]);

const activeDmMapToolIdModel: PersistedStateModel<
  z.infer<typeof ActiveDmMapToolModel>
> = {
  encode: (value) => value,
  decode: (value) =>
    ActiveDmMapToolModel.catch(DragPanZoomMapTool.id).parse(value),
};

const MapPingMutation = graphql`
  mutation dmMap_MapPingMutation($input: MapPingInput!) {
    mapPing(input: $input)
  }
`;

const DMMapFragment = graphql`
  fragment dmMap_DMMapFragment on Map {
    id
    displayView {
      x
      y
      width
      height
    }
    grid {
      offsetX
      offsetY
      columnWidth
      columnHeight
    }
    ...pixiMapView_MapFragment
    ...sharedTokenMenu_MapFragment
    ...mapTokenActions_MapFragment
    ...mapContextMenuRenderer_MapFragment
    ...dmMap_GridSettingButton_MapFragment
    ...dmMap_GridConfigurator_MapFragment
  }
`;

export const DmMap = (props: {
  map: dmMap_DMMapFragment$key;
  displaysQueryReference: PreloadedQuery<tableDisplay_DisplaysQuery>;
  password: string;
  liveMapId: string | null;
  hideMap: () => void;
  showMapModal: () => void;
  openNotes: () => void;
  openMediaLibrary: () => void;
  sendLiveMap: (fogImage: Blob) => void;
  saveFogProgress: (fogImage: Blob) => void;
  updateToken: (id: string, changes: TokenChanges) => void;
  controlRef: React.MutableRefObject<MapControlInterface | null>;
}): React.ReactElement => {
  const map = useFragment(DMMapFragment, props.map);
  const chatPosition = React.useContext(ChatPositionContext);
  const [mapPing] = useMutation<dmMap_MapPingMutation>(MapPingMutation);
  const controlRef = props.controlRef;

  const [isCompendiumOpen, setIsCompendiumOpen] = React.useState(false);
  const [activeToolId, setActiveToolId] = usePersistedState(
    "activeDmTool",
    activeDmMapToolIdModel,
  );

  const userSelectedTool = React.useMemo(() => {
    return (dmTools.find((tool) => tool.tool.id === activeToolId) ?? dmTools[0])
      .tool;
  }, [activeToolId]);

  const [toolOverride, setToolOverride] = React.useState<null | MapTool>(null);
  const activeTool = toolOverride ?? userSelectedTool;

  const [tokenStamp, setTokenStamp] = React.useState<TokenStamp | null>(null);
  const tokenStampContext = React.useMemo<TokenStampContextValue>(
    () => ({ stamp: tokenStamp, setStamp: setTokenStamp }),
    [tokenStamp],
  );
  const selectTool = (tool: MapTool) => {
    setTokenStamp(null);
    setActiveToolId(tool.id);
  };

  const isCurrentMapLive = map.id !== null && map.id === props.liveMapId;
  const isOtherMapLive = props.liveMapId !== null;

  const tableDisplays = useTableDisplays({
    displaysQueryReference: props.displaysQueryReference,
    mapId: map.id,
    isLive: isCurrentMapLive,
    displayView: map.displayView ?? null,
    controlRef,
  });

  const asyncClipBoardApi = useAsyncClipboardApi();

  const copyMapToClipboard = () => {
    const control = controlRef.current;
    if (!control || !asyncClipBoardApi) {
      return;
    }
    const { clipboard, ClipboardItem } = asyncClipBoardApi;
    control.exportImage().then((blob) => {
      clipboard
        .write([
          new ClipboardItem({
            [blob.type]: blob,
          }),
        ])
        .then(() => {
          toast.success("Copied map image to clipboard.");
        })
        .catch(console.error);
    });
  };

  const sendLiveMap = () => {
    controlRef.current?.fog
      .exportImage()
      .then(props.sendLiveMap)
      .catch(console.error);
  };

  const fillFog = (mode: FogMode) => {
    const control = controlRef.current;
    if (!control) {
      return;
    }
    control.fog.fill(mode);
    control.fog.exportImage().then(props.saveFogProgress).catch(console.error);
  };

  const [confirmDialogNode, showDialog] = useConfirmationDialog();

  const [configureGridMapToolState, setConfigureGridMapToolState] =
    useResetState<ConfigureMapToolState>(
      () => ({
        offsetX: map.grid?.offsetX ?? 0,
        offsetY: map.grid?.offsetY ?? 0,
        columnWidth: map.grid?.columnWidth ?? 50,
        columnHeight: map.grid?.columnHeight ?? 50,
      }),
      [map.grid],
    );

  return (
    <FlatContextProvider
      value={[
        [ContextMenuStoreProvider, {}] as ComponentWithPropsTuple<
          React.ComponentProps<typeof ContextMenuStoreProvider>
        >,
        [SharedTokenStateProvider, {}] as ComponentWithPropsTuple<
          React.ComponentProps<typeof SharedTokenStateProvider>
        >,
        [
          TokenStampContext.Provider,
          { value: tokenStampContext },
        ] as ComponentWithPropsTuple<
          React.ComponentProps<typeof TokenStampContext.Provider>
        >,
        [
          MarkAreaToolContext.Provider,
          {
            value: {
              onMarkArea: ([x, y]) => {
                mapPing({
                  variables: {
                    input: {
                      mapId: map.id,
                      x,
                      y,
                    },
                  },
                });
              },
            },
          },
        ] as ComponentWithPropsTuple<
          React.ComponentProps<typeof MarkAreaToolContext.Provider>
        >,
        [BrushToolContextProvider, {}],
        [
          ConfigureGridMapToolContext.Provider,
          {
            value: {
              state: configureGridMapToolState,
              setState: setConfigureGridMapToolState,
            },
          },
        ] as ComponentWithPropsTuple<
          React.ComponentProps<typeof ConfigureGridMapToolContext.Provider>
        >,
        [AreaSelectContextProvider, {}],
        [TokenMarkerContextProvider, {}],
        [
          UpdateTokenContext.Provider,
          { value: props.updateToken },
        ] as ComponentWithPropsTuple<
          React.ComponentProps<(typeof UpdateTokenContext)["Provider"]>
        >,
        [
          IsDungeonMasterContext.Provider,
          { value: true },
        ] as ComponentWithPropsTuple<
          React.ComponentProps<(typeof IsDungeonMasterContext)["Provider"]>
        >,
      ]}
    >
      <TokenBagDropTarget mapId={map.id} controlRef={controlRef}>
        <PixiMapView
          map={map}
          activeTool={activeTool}
          controlRef={controlRef}
          fogOpacity={0.5}
          onFogChange={props.saveFogProgress}
          displayOutlines={tableDisplays.outlines}
        />
      </TokenBagDropTarget>
      <DmMapKeyboardShortcuts
        map={map}
        tools={dmTools}
        onSelectTool={selectTool}
        onStopStamping={tokenStamp ? () => setTokenStamp(null) : null}
        onSendToPlayers={sendLiveMap}
        onShowViewOnDisplays={
          isCurrentMapLive ? tableDisplays.showViewOnDisplays : null
        }
        controlRef={controlRef}
        isEnabled={toolOverride !== ConfigureGridMapTool}
      />

      {toolOverride !== ConfigureGridMapTool ? (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center max-[580px]:top-4 max-[580px]:items-start">
            <Toolbar aria-label="Map tools">
              <ToolbarLogo />
              {dmTools.map((record) => (
                <ToolButton
                  key={record.tool.id}
                  record={record}
                  isActive={record.tool === userSelectedTool}
                  setActiveTool={() => selectTool(record.tool)}
                />
              ))}
              <ToolbarSeparator />
              <FogModeButtons />
              <ToolbarSeparator />
              <ToolbarButton
                icon={<Droplet fill="currentColor" />}
                label="Shroud All"
                onClick={() =>
                  showDialog({
                    header: "Shroud All",
                    body: "Do you really want to shroud the whole map?",
                    onConfirm: () => fillFog(FogMode.shroud),
                  })
                }
              />
              <ToolbarButton
                icon={<Droplet />}
                label="Clear All"
                onClick={() =>
                  showDialog({
                    header: "Clear All",
                    body: "Do you really want to clear the whole map?",
                    onConfirm: () => fillFog(FogMode.clear),
                  })
                }
              />
            </Toolbar>
          </div>
          <animated.div
            className="pointer-events-none absolute bottom-3 left-0 flex flex-wrap justify-center gap-x-6 gap-y-2"
            style={{
              // Centers the toolbars in the part of the map the chat leaves visible.
              right:
                chatPosition !== null
                  ? to(chatPosition.x, (x) => chatPosition.width - x)
                  : 0,
            }}
          >
            <Toolbar orientation="horizontal" aria-label="Map">
              <GridSettingButton
                map={map}
                enterConfigureGridMode={() => {
                  setToolOverride(ConfigureGridMapTool);
                }}
              />
              <ToolbarButton
                icon={<MapIcon />}
                label="Map Library"
                onClick={props.showMapModal}
              />
              <ToolbarButton
                icon={<ImageIcon />}
                label="Media Library"
                onClick={props.openMediaLibrary}
              />
              <ToolbarButton
                icon={<BookOpen />}
                label="Notes"
                onClick={props.openNotes}
              />
              <ToolbarButton
                icon={<BookMarked />}
                label="Compendium"
                onClick={() => setIsCompendiumOpen(true)}
              />
              <TokenBagToolbarButton />
            </Toolbar>
            <Toolbar orientation="horizontal" aria-label="Sharing">
              <ToolbarButton
                icon={<Pause />}
                label="Stop Sharing"
                className="text-destructive hover:text-destructive"
                disabled={props.liveMapId === null}
                onClick={props.hideMap}
              />
              {isCurrentMapLive ? (
                <ToolbarStatus
                  icon={<Radio />}
                  label="Live"
                  className="text-emerald-600"
                />
              ) : isOtherMapLive ? (
                <ToolbarStatus
                  icon={<Radio />}
                  label="Live"
                  title="Another map is live"
                  className="text-amber-500"
                />
              ) : (
                <ToolbarStatus
                  icon={<Radio />}
                  label="Not Live"
                  className="text-muted-foreground"
                />
              )}
              {asyncClipBoardApi ? (
                <ToolbarButton
                  icon={<Clipboard />}
                  label="Clipboard"
                  onClick={copyMapToClipboard}
                />
              ) : null}
              <ToolbarButton
                icon={<Monitor />}
                label="To Display"
                shortcut={shortcuts.showViewOnDisplays}
                disabled={!isCurrentMapLive}
                onClick={tableDisplays.showViewOnDisplays}
              />
              <ToolbarButton
                icon={<Send />}
                label="Send"
                shortcut={shortcuts.sendToPlayers}
                onClick={sendLiveMap}
              />
            </Toolbar>
          </animated.div>
        </>
      ) : (
        <GridConfigurator
          map={map}
          onAbort={() => {
            setToolOverride(null);
          }}
          onConfirm={() => {
            setToolOverride(null);
          }}
        />
      )}
      {confirmDialogNode}
      {isCompendiumOpen ? (
        <CompendiumDialog close={() => setIsCompendiumOpen(false)} />
      ) : null}
      {tokenStamp ? (
        <StampingIndicator
          stamp={tokenStamp}
          onStop={() => setTokenStamp(null)}
        />
      ) : null}
      <TokenBag mapId={map.id} controlRef={controlRef} />
      <SharedTokenMenu map={map} />
      <ContextMenuRenderer map={map} />
    </FlatContextProvider>
  );
};

const TokenBagToolbarButton = (): React.ReactElement => {
  const { isOpen, setIsOpen } = useRequiredContext(TokenBagContext);
  return (
    <ToolbarButton
      icon={<Backpack />}
      label="Token Bag"
      aria-pressed={isOpen}
      onClick={() => setIsOpen(!isOpen)}
    />
  );
};

const TokenBag = (props: {
  mapId: string;
  controlRef: React.RefObject<MapControlInterface | null>;
}): React.ReactElement => {
  const { isOpen } = useRequiredContext(TokenBagContext);
  return (
    <>
      {isOpen ? (
        <TokenBagWindow mapId={props.mapId} controlRef={props.controlRef} />
      ) : null}
      <TokenBagItemEditorDialog />
    </>
  );
};

const StampingIndicator = (props: {
  stamp: TokenStamp;
  onStop: () => void;
}): React.ReactElement => {
  const chatPosition = React.useContext(ChatPositionContext);
  return (
    <animated.div
      className="pointer-events-none absolute top-3 left-0 z-10 flex justify-center"
      style={{
        right:
          chatPosition !== null
            ? to(chatPosition.x, (x) => chatPosition.width - x)
            : 0,
      }}
    >
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-2 rounded-full border bg-background py-1 pr-1 pl-3 text-sm shadow-lg"
      >
        <Stamp className="size-4" />
        <span>
          Stamping <span className="font-medium">{props.stamp.title}</span>:
          click the map to place copies
        </span>
        <Button size="xs" variant="ghost" onClick={props.onStop}>
          Stop <kbd className="text-muted-foreground">Esc</kbd>
        </Button>
      </div>
    </animated.div>
  );
};

const FogModeButtons = (): React.ReactElement => {
  const { state, setState } = useRequiredContext(BrushToolContext);
  return (
    <>
      <ToolbarButton
        icon={<Eye />}
        label="Reveal"
        shortcut={shortcuts.toggleFogMode}
        aria-pressed={state.fogMode === FogMode.clear}
        onClick={() =>
          setState((state) => ({ ...state, fogMode: FogMode.clear }))
        }
      />
      <ToolbarButton
        icon={<EyeOff />}
        label="Shroud"
        shortcut={shortcuts.toggleFogMode}
        aria-pressed={state.fogMode === FogMode.shroud}
        onClick={() =>
          setState((state) => ({ ...state, fogMode: FogMode.shroud }))
        }
      />
    </>
  );
};

const ToolButton = (props: {
  record: ToolMapRecord;
  setActiveTool: () => void;
  isActive: boolean;
}): React.ReactElement => {
  const [showMenu, setShowMenu] = React.useState(false);
  const { MenuComponent } = props.record;

  const button = (
    <ToolbarButton
      icon={props.record.icon}
      label={props.record.name}
      shortcut={props.record.shortcut}
      aria-pressed={props.isActive}
      onClick={props.setActiveTool}
    />
  );

  if (!MenuComponent) {
    return button;
  }

  return (
    <Popover open={props.isActive && showMenu} onOpenChange={setShowMenu}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent side="right" align="start" sideOffset={12}>
        <MenuComponent />
      </PopoverContent>
    </Popover>
  );
};

const GridConfigurator_MapFragment = graphql`
  fragment dmMap_GridConfigurator_MapFragment on Map {
    id
    showGrid
    showGridToPlayers
  }
`;

const GridConfigurator = (props: {
  map: dmMap_GridConfigurator_MapFragment$key;
  onAbort: () => void;
  onConfirm: () => void;
}): React.ReactElement => {
  const map = useFragment(GridConfigurator_MapFragment, props.map);
  const [mapUpdateGrid] = useMutation<dmMap_mapUpdateGridMutation>(
    MapUpdateGridMutation,
  );

  const { state, setState } = useRequiredContext(ConfigureGridMapToolContext);
  const chatPosition = React.useContext(ChatPositionContext);

  const fields = [
    { key: "offsetX", label: "X-Coordinate" },
    { key: "offsetY", label: "Y-Coordinate" },
    { key: "columnWidth", label: "Column Width" },
    { key: "columnHeight", label: "Column Height" },
  ] as const;

  return (
    <animated.section
      aria-labelledby="grid-configurator-title"
      className="absolute bottom-3 z-10 flex w-[calc(100%-1.5rem)] max-w-md flex-col gap-4 rounded-xl border bg-background p-4 shadow-lg"
      style={{
        right:
          chatPosition !== null
            ? to(chatPosition.x, (x) => chatPosition.width - x + 12)
            : 12,
      }}
    >
      <div className="flex flex-col gap-1">
        <h2 id="grid-configurator-title" className="text-lg font-semibold">
          Grid Configurator
        </h2>
        <p className="text-sm text-muted-foreground">
          Hold <kbd className="font-semibold">Alt</kbd> and drag to move the
          grid with the mouse.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((field) => (
          <div key={field.key} className="flex flex-col gap-2">
            <Label htmlFor={`grid-${field.key}`}>{field.label}</Label>
            <NumberInput
              id={`grid-${field.key}`}
              value={state[field.key]}
              onValueChange={(value) =>
                setState((state) => ({ ...state, [field.key]: value }))
              }
            />
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={props.onAbort}>
          <X /> Cancel
        </Button>
        <Button
          onClick={() => {
            mapUpdateGrid({
              variables: {
                input: {
                  mapId: map.id,
                  grid: {
                    color: "rgba(0, 0, 0, 0.08)",
                    columnWidth: state.columnWidth,
                    columnHeight: state.columnHeight,
                    offsetX: state.offsetX,
                    offsetY: state.offsetY,
                  },
                  showGrid: map.showGrid,
                  showGridToPlayers: map.showGridToPlayers,
                },
              },
              onCompleted: props.onConfirm,
              onError: props.onConfirm,
            });
          }}
        >
          <Check /> Confirm
        </Button>
      </div>
    </animated.section>
  );
};
