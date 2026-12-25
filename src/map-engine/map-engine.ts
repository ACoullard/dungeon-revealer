import {
  autoDetectRenderer,
  Container,
  FederatedPointerEvent,
  Graphics,
  ImageSource,
  Renderer,
  Sprite,
  Texture,
  Ticker,
} from "pixi.js";
import { Viewport } from "pixi-viewport";
import type { FogMode } from "../canvas-draw-utilities";
import { FogLayer } from "./fog-layer";
import { GridLayer, GridSource } from "./grid-layer";
import { PingLayer } from "./ping-layer";
import type { Vector2D } from "./fog-operations";
import { loadImageBitmap } from "./load-image-bitmap";
import { coverScale, type Rect } from "./display-view";
import { TileLayer, TileSource } from "./tile-layer";
import {
  SELECTION_COLOR,
  TokenData,
  TokenDisplayOptions,
  TokenEvents,
  TokenLayer,
} from "./token-layer";
import {
  createToolController,
  EngineTool,
  rectangleBetween,
  ToolController,
} from "./tools";
import {
  hasModifier,
  isPanKey,
  keyboardPanDirection,
  matchesShortcut,
  shortcuts,
  shouldIgnoreShortcut,
} from "../keyboard-shortcuts";

export type { GridSource, Rect, Vector2D };

type Size = { width: number; height: number };

export type MapImageSource = {
  /** Identifies the map; changing it resets the view. */
  mapId: string;
  /** `null` if unknown, in which case it is read from the image. */
  size: Size | null;
  /** Changes with the image content; `null` if unknown. */
  version: string | null;
  /** The full image, shown until tiles are available. */
  url: string;
  tiles: TileSource | null;
};

export type MapEngineEvents = TokenEvents & {
  /** Called with the encoded fog after each edit made with a tool. */
  onFogChange?: (image: Blob) => void;
  onMapPointerDown?: () => void;
  onMapContextMenu?: (
    clientPosition: Vector2D,
    imagePosition: Vector2D,
  ) => void;
  /** Called when the map is pressed and held without moving. */
  onMapHold?: (position: Vector2D) => void;
  /**
   * Enables selecting the tokens inside a box dragged with Shift held, which
   * replaces the selection, or with Ctrl/Cmd + Shift, which adds to it.
   */
  onTokenBoxSelect?: (ids: ReadonlyArray<string>, isAdditive: boolean) => void;
};

export type FogSource = {
  /** Changing the URL reloads the fog, discarding edits. */
  url: string | null;
  opacity: number;
};

/** Long edge of the images shown while tiles are unavailable; fits every GPU's texture limit. */
const MAXIMUM_TEXTURE_SIDE_LENGTH = 4096;
/** Share of the canvas covered by the map in the initial view. */
const FIT_RATIO = 0.95;
const ZOOM_STEP = 1.1;
const ANIMATION_TIME = 200;
/** Longer presses are not taps. */
const MAXIMUM_TAP_DURATION = 300;
/** Screen pixels the pointer may move during a tap. */
const TAP_DISTANCE = 4;
/** Screen pixels per second panned with the keyboard. */
const KEYBOARD_PAN_SPEED = 900;
/** Longest frame accounted for in keyboard panning, so stalls do not jump. */
const MAXIMUM_PAN_FRAME_TIME = 100;

type Press = {
  pointerId: number;
  button: number;
  startedAt: number;
  startX: number;
  startY: number;
};

type BoxSelection = { from: Vector2D; to: Vector2D; isAdditive: boolean };

const drawBoxSelection = (
  graphics: Graphics,
  { from, to }: BoxSelection,
  pixelSize: number,
) => {
  // A dark border under a light one stands out on light and dark maps alike.
  rectangleBetween(graphics, from, to)
    .fill({ color: SELECTION_COLOR, alpha: 0.15 })
    .stroke({ width: pixelSize * 3, color: 0x000000, alpha: 0.6 });
  rectangleBetween(graphics, from, to).stroke({
    width: pixelSize,
    color: SELECTION_COLOR,
  });
};

const DISPLAY_OUTLINE_COLOR = 0x38bdf8;

const drawDisplayOutline = (
  graphics: Graphics,
  { x, y, width, height }: Rect,
  pixelSize: number,
) => {
  graphics
    .rect(x, y, width, height)
    .stroke({ width: pixelSize * 5, color: 0x000000, alpha: 0.6 });
  graphics
    .rect(x, y, width, height)
    .stroke({ width: pixelSize * 2, color: DISPLAY_OUTLINE_COLOR });
};

/** A sprite showing a downscaled image across the whole map. */
class StretchedImage {
  readonly sprite: Sprite;
  private bitmap: ImageBitmap;

  constructor(bitmap: ImageBitmap) {
    this.bitmap = bitmap;
    this.sprite = new Sprite(
      new Texture({
        source: new ImageSource({
          resource: bitmap,
          autoGenerateMipmaps: true,
          scaleMode: "linear",
        }),
      }),
    );
  }

  setSize(size: Size) {
    this.sprite.width = size.width;
    this.sprite.height = size.height;
  }

  destroy() {
    this.sprite.destroy({ texture: true, textureSource: true });
    this.bitmap.close();
  }
}

/**
 * Renders a map with pan and zoom, and the tools for editing it. All positions
 * are in image coordinates, i.e. pixels of the full-resolution map image.
 *
 * Renders only when something changed. Safe to destroy at any time, including
 * while the renderer is initializing.
 *
 * A non-interactive engine ignores all input and shows the area given to
 * `frameArea`, or the whole map.
 */
export class MapEngine {
  private host: HTMLElement;
  private authorization: string | null;
  private readonly isInteractive: boolean;
  private renderer: Renderer | null = null;
  private viewport: Viewport | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly ticker = new Ticker();
  private readonly stage = new Container();
  private readonly mapLayer = new Container();
  private readonly gridLayer = new GridLayer();
  private readonly pingLayer = new PingLayer();
  private readonly preview = new Graphics();
  private readonly outlineLayer = new Graphics();
  private displayOutlines: ReadonlyArray<Rect> = [];
  private framedArea: Rect | null = null;
  private grid: GridSource | null = null;
  private destroyed = false;
  private needsRender = true;

  private mapSource: MapImageSource | null = null;
  private imageSize: Size | null = null;
  private tileLayer: TileLayer | null = null;
  private fallbackImage: StretchedImage | null = null;
  private fallbackRequest: AbortController | null = null;

  private fogSource: FogSource = { url: null, opacity: 1 };
  private fog: FogLayer | null = null;
  private tokenLayer: TokenLayer | null = null;
  private tokens: {
    tokens: ReadonlyArray<TokenData>;
    options: TokenDisplayOptions;
  } | null = null;
  private events: MapEngineEvents = {};
  private isSavingFog = false;
  private hasUnsavedFog = false;

  private tool: EngineTool = { type: "pan" };
  private toolController: ToolController | null = null;
  private toolType: EngineTool["type"] | null = null;
  private pointer: Vector2D | null = null;
  private press: Press | null = null;
  private boxSelection: BoxSelection | null = null;
  private cancelHold: (() => void) | null = null;
  private isAltPressed = false;
  private isSpacePressed = false;
  private isPointerOverMap = false;
  private readonly heldPanKeys = new Set<string>();

  constructor(
    host: HTMLElement,
    options: { authorization: string | null; isInteractive?: boolean },
  ) {
    this.host = host;
    this.authorization = options.authorization;
    this.isInteractive = options.isInteractive ?? true;
    void this.initialize().catch((error) => console.error(error));
  }

  setMapImage(source: MapImageSource) {
    const previous = this.mapSource;
    this.mapSource = source;
    if (this.viewport) {
      this.applyMapImage(previous);
    }
  }

  setFog(source: FogSource) {
    this.fogSource = source;
    if (this.viewport) {
      this.applyFog();
    }
  }

  setEventHandlers(events: MapEngineEvents) {
    this.events = events;
    this.tokenLayer?.setEvents(events);
  }

  /** `null` hides the grid. */
  setGrid(grid: GridSource | null) {
    this.grid = grid;
    this.drawGrid();
  }

  /** Marks a position with an animated ring. */
  showPing(position: Vector2D) {
    this.pingLayer.add(position);
    this.requestRender();
  }

  /** Renders the map with the fog as players see it, at up to 4096 pixels on the long edge. */
  async exportImage(): Promise<Blob> {
    const source = this.mapSource;
    if (!source || !this.fog) {
      throw new Error("The map is not ready.");
    }
    const [{ bitmap: map }, fog] = await Promise.all([
      loadImageBitmap(source.url, {
        authorization: this.authorization,
        maximumSideLength: MAXIMUM_TEXTURE_SIDE_LENGTH,
        size: this.imageSize ?? undefined,
      }),
      this.fog.exportImage().then((image) => createImageBitmap(image)),
    ]);
    const canvas = new OffscreenCanvas(map.width, map.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(map, 0, 0);
    context.drawImage(fog, 0, 0, map.width, map.height);
    map.close();
    fog.close();
    return canvas.convertToBlob({ type: "image/png" });
  }

  setTokens(tokens: ReadonlyArray<TokenData>, options: TokenDisplayOptions) {
    this.tokens = { tokens, options };
    this.tokenLayer?.setTokens(tokens, options);
  }

  setTool(tool: EngineTool) {
    this.tool = tool;
    if (this.viewport) {
      this.applyTool();
    }
  }

  /** Covers or reveals the whole map. */
  fillFog(mode: FogMode) {
    this.fog?.apply([{ type: "fill", mode }]);
  }

  exportFog(): Promise<Blob> {
    if (!this.fog) {
      return Promise.reject(new Error("The map is not ready."));
    }
    return this.fog.exportImage();
  }

  center() {
    const viewport = this.viewport;
    const size = this.imageSize;
    if (!viewport || !size) {
      return;
    }
    viewport.animate({
      position: { x: size.width / 2, y: size.height / 2 },
      scale: this.fitScale(size),
      time: ANIMATION_TIME,
      ease: "easeInOutSine",
    });
  }

  zoomIn() {
    this.zoomBy(ZOOM_STEP);
  }

  zoomOut() {
    this.zoomBy(1 / ZOOM_STEP);
  }

  /** The pointer position on the map, `null` if the pointer is elsewhere. */
  getPointerPosition(): Vector2D | null {
    return this.isPointerOverMap ? this.pointer : null;
  }

  getViewCenter(): Vector2D {
    const center = this.viewport?.center;
    return center ? [center.x, center.y] : [0, 0];
  }

  /** The area of the map shown on the canvas. */
  getVisibleArea(): Rect {
    const bounds = this.viewport?.getVisibleBounds();
    return bounds
      ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
      : { x: 0, y: 0, width: 0, height: 0 };
  }

  /**
   * Shows `area` centered and as large as the canvas allows without showing
   * anything outside it; `null` shows the whole map. Kept when the canvas resizes.
   */
  frameArea(area: Rect | null) {
    const previous = this.framedArea;
    if (
      previous === area ||
      (previous &&
        area &&
        previous.x === area.x &&
        previous.y === area.y &&
        previous.width === area.width &&
        previous.height === area.height)
    ) {
      return;
    }
    this.framedArea = area;
    if (this.viewport && this.imageSize) {
      this.applyFrame({ animate: true });
    }
  }

  /** Outlines areas of the map, e.g. what table displays show. */
  setDisplayOutlines(areas: ReadonlyArray<Rect>) {
    this.displayOutlines = areas;
    this.requestRender();
  }

  /** Converts a position relative to the page viewport to image coordinates. */
  clientToImage([x, y]: Vector2D): Vector2D {
    const viewport = this.viewport;
    const canvas = this.renderer?.canvas;
    if (!viewport || !canvas) {
      return [0, 0];
    }
    const bounds = canvas.getBoundingClientRect();
    const point = viewport.toWorld(x - bounds.left, y - bounds.top);
    return [point.x, point.y];
  }

  destroy() {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.viewport = null;
    this.resizeObserver?.disconnect();
    this.cancelHold?.();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.renderer?.canvas.removeEventListener(
      "pointerenter",
      this.onPointerEnter,
    );
    this.renderer?.canvas.removeEventListener(
      "pointerleave",
      this.onPointerLeave,
    );
    this.fallbackRequest?.abort();
    this.ticker.stop();
    this.tileLayer?.destroy();
    this.fallbackImage?.destroy();
    this.fog?.destroy();
    this.tokenLayer?.destroy();
    // The viewport removes itself from the ticker, so the ticker goes last.
    this.stage.destroy({ children: true });
    this.ticker.destroy();
    this.renderer?.canvas.remove();
    this.renderer?.destroy();
  }

  private async initialize() {
    const renderer = await autoDetectRenderer({
      preference: "webgl",
      width: this.host.clientWidth,
      height: this.host.clientHeight,
      resolution: window.devicePixelRatio,
      autoDensity: true,
      background: "#000000",
    });
    if (this.destroyed) {
      renderer.destroy();
      return;
    }
    this.renderer = renderer;
    renderer.canvas.style.display = "block";
    this.host.appendChild(renderer.canvas);

    const viewport = new Viewport({
      screenWidth: this.host.clientWidth,
      screenHeight: this.host.clientHeight,
      events: renderer.events,
      ticker: this.ticker,
      passiveWheel: false,
    });
    if (this.isInteractive) {
      // The right mouse button opens context menus.
      viewport
        .drag({ mouseButtons: "left-middle" })
        .pinch()
        .wheel()
        .decelerate({ friction: 0.9 });
    } else {
      viewport.eventMode = "none";
      viewport.interactiveChildren = false;
    }
    this.fog = new FogLayer({
      renderer,
      authorization: this.authorization,
      onChange: this.requestRender,
    });
    this.tokenLayer = new TokenLayer({
      authorization: this.authorization,
      onChange: this.requestRender,
      toImage: (point) => {
        const world = viewport.toWorld(point);
        return [world.x, world.y];
      },
    });
    this.tokenLayer.setEvents(this.events);
    if (this.tokens) {
      this.tokenLayer.setTokens(this.tokens.tokens, this.tokens.options);
    }
    viewport.addChild(
      this.mapLayer,
      this.gridLayer,
      this.fog.sprite,
      this.tokenLayer,
      this.outlineLayer,
      this.pingLayer,
      this.preview,
    );
    this.stage.addChild(viewport);
    this.viewport = viewport;

    if (this.isInteractive) {
      viewport.on("pointerdown", this.onPointerDown);
      viewport.on("globalpointermove", this.onPointerMove);
      viewport.on("pointerup", this.onPointerUp);
      viewport.on("pointerupoutside", this.onPointerUp);
      renderer.canvas.addEventListener("pointerenter", this.onPointerEnter);
      renderer.canvas.addEventListener("pointerleave", this.onPointerLeave);
      window.addEventListener("keydown", this.onKeyDown);
      window.addEventListener("keyup", this.onKeyUp);
      window.addEventListener("blur", this.onBlur);
      this.ticker.add(this.panWithKeyboard);
    }
    this.ticker.add(this.renderFrame);
    this.ticker.start();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);

    this.applyMapImage(null);
    this.applyFog();
    this.applyTool();
  }

  private renderFrame = () => {
    const viewport = this.viewport;
    const renderer = this.renderer;
    if (
      !viewport ||
      !renderer ||
      (!viewport.dirty && !this.needsRender && !this.pingLayer.isAnimating)
    ) {
      return;
    }
    viewport.dirty = false;
    this.needsRender = false;
    this.tileLayer?.setView(
      viewport.getVisibleBounds(),
      viewport.scale.x * renderer.resolution,
    );
    this.tokenLayer?.setResolution(viewport.scale.x * renderer.resolution);
    this.pingLayer.animate(1 / viewport.scale.x);
    this.preview.clear();
    if (
      this.toolController?.dragMode !== "tool" ||
      this.isToolHandlingPointer()
    ) {
      this.toolController?.drawPreview(
        this.preview,
        this.pointer,
        1 / viewport.scale.x,
      );
    }
    if (this.boxSelection) {
      drawBoxSelection(this.preview, this.boxSelection, 1 / viewport.scale.x);
    }
    this.outlineLayer.clear();
    for (const area of this.displayOutlines) {
      drawDisplayOutline(this.outlineLayer, area, 1 / viewport.scale.x);
    }
    renderer.render(this.stage);
  };

  private requestRender = () => {
    this.needsRender = true;
  };

  private panWithKeyboard = () => {
    const viewport = this.viewport;
    if (!viewport || this.heldPanKeys.size === 0) {
      return;
    }
    const [x, y] = keyboardPanDirection(this.heldPanKeys);
    if (x === 0 && y === 0) {
      return;
    }
    const distance =
      (KEYBOARD_PAN_SPEED *
        Math.min(this.ticker.deltaMS, MAXIMUM_PAN_FRAME_TIME)) /
      1000 /
      viewport.scale.x;
    const center = viewport.center;
    viewport.moveCenter(center.x + x * distance, center.y + y * distance);
  };

  private toImage(event: FederatedPointerEvent): Vector2D {
    const point = this.viewport!.toWorld(event.global);
    return [point.x, point.y];
  }

  private onPointerDown = (event: FederatedPointerEvent) => {
    if (this.press) {
      return;
    }
    this.press = {
      pointerId: event.pointerId,
      button: event.button,
      startedAt: performance.now(),
      startX: event.global.x,
      startY: event.global.y,
    };
    if (event.button !== 0) {
      return;
    }
    const point = this.toImage(event);
    if (event.shiftKey && this.canBoxSelect()) {
      this.boxSelection = {
        from: point,
        to: point,
        isAdditive: event.ctrlKey || event.metaKey,
      };
      this.updateDragMode();
      return;
    }
    this.events.onMapPointerDown?.();
    const holdTimeout = setTimeout(
      () => this.events.onMapHold?.(point),
      MAXIMUM_TAP_DURATION,
    );
    this.cancelHold = () => clearTimeout(holdTimeout);
    if (this.isToolHandlingPointer()) {
      this.toolController?.pointerDown(point);
    }
  };

  private canBoxSelect() {
    return (
      this.tool.type === "pan" &&
      !this.isAltPressed &&
      !this.isSpacePressed &&
      this.events.onTokenBoxSelect !== undefined
    );
  }

  /** Whether pointer input goes to the tool rather than only panning the map. */
  private isToolHandlingPointer() {
    if (this.isSpacePressed) {
      return false;
    }
    return this.toolController?.dragMode === "alt"
      ? this.isAltPressed
      : !this.isAltPressed;
  }

  private onPointerMove = (event: FederatedPointerEvent) => {
    this.pointer = this.toImage(event);
    const press = this.press;
    if (event.pointerId === press?.pointerId) {
      if (
        Math.hypot(
          event.global.x - press.startX,
          event.global.y - press.startY,
        ) >= TAP_DISTANCE
      ) {
        this.cancelHold?.();
      }
      if (this.boxSelection) {
        this.boxSelection.to = this.pointer;
      } else if (press.button === 0 && this.isToolHandlingPointer()) {
        this.toolController?.pointerMove(this.pointer);
      }
    } else if (this.press) {
      // A second pointer starts a pinch.
      this.cancelHold?.();
    }
    this.requestRender();
  };

  private onPointerUp = (event: FederatedPointerEvent) => {
    const press = this.press;
    if (event.pointerId !== press?.pointerId) {
      return;
    }
    this.press = null;
    this.cancelHold?.();
    const isTap =
      performance.now() - press.startedAt < MAXIMUM_TAP_DURATION &&
      Math.hypot(event.global.x - press.startX, event.global.y - press.startY) <
        TAP_DISTANCE;
    const point = this.toImage(event);
    const boxSelection = this.boxSelection;
    if (boxSelection) {
      this.boxSelection = null;
      this.updateDragMode();
      this.events.onTokenBoxSelect?.(
        this.tokenLayer?.idsInRectangle(boxSelection.from, point) ?? [],
        boxSelection.isAdditive,
      );
    } else if (press.button === 0 && this.isToolHandlingPointer()) {
      this.toolController?.pointerUp(point, isTap);
    } else if (press.button === 2 && isTap) {
      this.events.onMapContextMenu?.([event.clientX, event.clientY], point);
    }
    this.requestRender();
  };

  private onPointerEnter = () => {
    this.isPointerOverMap = true;
  };

  private onPointerLeave = () => {
    this.isPointerOverMap = false;
    this.pointer = null;
    this.requestRender();
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      this.press = null;
      this.boxSelection = null;
      this.toolController?.cancel();
      this.updateDragMode();
      this.requestRender();
      return;
    }
    if (event.key === "Alt") {
      this.setPanModifiers({ isAltPressed: true });
      return;
    }
    if (shouldIgnoreShortcut(event)) {
      return;
    }
    // Space only pans over the map, so it still activates focused buttons elsewhere.
    if (
      event.code === "Space" &&
      (this.isSpacePressed || this.isPointerOverMap)
    ) {
      this.setPanModifiers({ isSpacePressed: true });
    } else if (matchesShortcut(event, shortcuts.zoomIn)) {
      this.zoomIn();
    } else if (matchesShortcut(event, shortcuts.zoomOut)) {
      this.zoomOut();
    } else if (matchesShortcut(event, shortcuts.fitMap)) {
      this.center();
    } else if (isPanKey(event.code) && !hasModifier(event)) {
      this.heldPanKeys.add(event.code);
    } else {
      return;
    }
    event.preventDefault();
  };

  private onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Alt") {
      this.setPanModifiers({ isAltPressed: false });
    } else if (event.code === "Space" && this.isSpacePressed) {
      event.preventDefault();
      this.setPanModifiers({ isSpacePressed: false });
    }
    this.heldPanKeys.delete(event.code);
  };

  private onBlur = () => {
    this.heldPanKeys.clear();
    this.setPanModifiers({ isAltPressed: false, isSpacePressed: false });
  };

  /** Holding Alt or Space pans the map with any tool. */
  private setPanModifiers(modifiers: {
    isAltPressed?: boolean;
    isSpacePressed?: boolean;
  }) {
    this.isAltPressed = modifiers.isAltPressed ?? this.isAltPressed;
    this.isSpacePressed = modifiers.isSpacePressed ?? this.isSpacePressed;
    this.updateDragMode();
    this.requestRender();
  }

  private updateDragMode() {
    const viewport = this.viewport;
    if (!viewport) {
      return;
    }
    if (
      this.boxSelection ||
      (this.toolController?.dragMode !== "pan" && this.isToolHandlingPointer())
    ) {
      viewport.plugins.pause("drag");
    } else {
      viewport.plugins.resume("drag");
    }
  }

  private applyTool() {
    const fog = this.fog;
    if (!fog) {
      return;
    }
    if (this.toolController && this.toolType === this.tool.type) {
      this.toolController.update(this.tool);
    } else {
      this.toolController?.cancel();
      this.press = null;
      this.boxSelection = null;
      this.toolType = this.tool.type;
      this.toolController = createToolController(this.tool, {
        fog,
        onFogEdited: this.saveFog,
        getImageSize: () => this.imageSize,
      });
    }
    this.updateDragMode();
    this.requestRender();
  }

  /** Encodes and reports the fog; edits made while encoding are saved afterwards. */
  private saveFog = () => {
    if (this.isSavingFog) {
      this.hasUnsavedFog = true;
      return;
    }
    this.isSavingFog = true;
    this.hasUnsavedFog = false;
    this.exportFog()
      .then((image) => {
        if (!this.destroyed) {
          this.events.onFogChange?.(image);
        }
      })
      .catch((error) => console.error(error))
      .finally(() => {
        this.isSavingFog = false;
        if (this.hasUnsavedFog && !this.destroyed) {
          this.saveFog();
        }
      });
  };

  private fitScale(size: Size) {
    const viewport = this.viewport!;
    return Math.min(
      (viewport.screenWidth * FIT_RATIO) / size.width,
      (viewport.screenHeight * FIT_RATIO) / size.height,
    );
  }

  private updateZoomLimits(size: Size) {
    // Framing must reach any scale, so a display never shows more than its area.
    if (!this.isInteractive) {
      return;
    }
    const fit = this.fitScale(size);
    this.viewport?.clampZoom({
      minScale: fit / 4,
      maxScale: Math.max(8, fit),
    });
  }

  private zoomBy(factor: number) {
    const viewport = this.viewport;
    if (!viewport) {
      return;
    }
    viewport.animate({
      scale: viewport.scale.x * factor,
      time: ANIMATION_TIME,
      ease: "easeInOutSine",
    });
  }

  /** Sets the map size and shows the whole map. */
  private setImageSize(size: Size) {
    const viewport = this.viewport!;
    this.imageSize = size;
    viewport.resize(
      viewport.screenWidth,
      viewport.screenHeight,
      size.width,
      size.height,
    );
    this.updateZoomLimits(size);
    this.applyFrame({ animate: false });
    this.applyFog();
    this.drawGrid();
  }

  /** Shows the framed area, or the whole map. Requires the image size. */
  private applyFrame({ animate }: { animate: boolean }) {
    const viewport = this.viewport!;
    const size = this.imageSize!;
    const area = this.framedArea;
    const scale = area
      ? coverScale(area, {
          width: viewport.screenWidth,
          height: viewport.screenHeight,
        })
      : this.fitScale(size);
    const center = area
      ? { x: area.x + area.width / 2, y: area.y + area.height / 2 }
      : { x: size.width / 2, y: size.height / 2 };
    if (animate) {
      viewport.animate({
        position: center,
        scale,
        time: ANIMATION_TIME,
        ease: "easeInOutSine",
      });
    } else {
      viewport.plugins.remove("animate");
      viewport.setZoom(scale);
      viewport.moveCenter(center.x, center.y);
    }
    this.requestRender();
  }

  private drawGrid() {
    if (this.imageSize) {
      this.gridLayer.setGrid(this.grid, this.imageSize);
    }
    this.requestRender();
  }

  private resize() {
    const viewport = this.viewport;
    const renderer = this.renderer;
    if (!viewport || !renderer) {
      return;
    }
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width === viewport.screenWidth && height === viewport.screenHeight) {
      return;
    }
    const size = this.imageSize;
    const previousFit = size ? this.fitScale(size) : 1;
    const center = viewport.center;
    renderer.resize(width, height);
    viewport.resize(width, height);
    if (size && !this.isInteractive) {
      this.applyFrame({ animate: false });
    } else if (size) {
      // Keep the zoom relative to the fitted view, so the map scales with the canvas.
      this.updateZoomLimits(size);
      viewport.setZoom((viewport.scale.x / previousFit) * this.fitScale(size));
      viewport.moveCenter(center);
    }
    this.requestRender();
    this.renderFrame();
  }

  private applyMapImage(previous: MapImageSource | null) {
    const source = this.mapSource;
    if (!source) {
      return;
    }
    const isNewMap = previous?.mapId !== source.mapId;
    const isNewImage =
      isNewMap ||
      previous?.version !== source.version ||
      previous?.url !== source.url;

    if (isNewImage) {
      this.imageSize = null;
      this.removeFallbackImage();
    }
    if (
      source.size &&
      (isNewMap ||
        source.size.width !== this.imageSize?.width ||
        source.size.height !== this.imageSize?.height)
    ) {
      this.setImageSize(source.size);
    }

    if (isNewImage || source.tiles?.baseUrl !== previous?.tiles?.baseUrl) {
      this.tileLayer?.destroy();
      this.tileLayer = null;
      if (source.tiles) {
        this.tileLayer = new TileLayer({
          source: source.tiles,
          authorization: this.authorization,
          onChange: () => {
            if (this.tileLayer?.isBaseLoaded) {
              this.removeFallbackImage();
            }
            this.requestRender();
          },
        });
        this.mapLayer.addChild(this.tileLayer);
      }
    }

    if (isNewImage && !source.tiles) {
      void this.loadFallbackImage(source);
    }
    this.requestRender();
  }

  private async loadFallbackImage(source: MapImageSource) {
    const controller = new AbortController();
    this.fallbackRequest = controller;
    try {
      const { bitmap, ...size } = await loadImageBitmap(source.url, {
        authorization: this.authorization,
        signal: controller.signal,
        maximumSideLength: MAXIMUM_TEXTURE_SIDE_LENGTH,
        size: source.size ?? undefined,
      });
      if (controller.signal.aborted || this.tileLayer?.isBaseLoaded) {
        bitmap.close();
        return;
      }
      if (!this.imageSize) {
        this.setImageSize(size);
      }
      this.fallbackImage = new StretchedImage(bitmap);
      this.fallbackImage.setSize(this.imageSize ?? size);
      this.mapLayer.addChildAt(this.fallbackImage.sprite, 0);
      this.requestRender();
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error(error);
      }
    }
  }

  private removeFallbackImage() {
    this.fallbackRequest?.abort();
    this.fallbackRequest = null;
    this.fallbackImage?.destroy();
    this.fallbackImage = null;
  }

  /** Loads the fog once the map size is known. */
  private applyFog() {
    const fog = this.fog;
    if (!fog) {
      return;
    }
    fog.sprite.alpha = this.fogSource.opacity;
    if (this.imageSize) {
      void fog.load(this.fogSource.url, this.imageSize);
    }
    this.requestRender();
  }
}
