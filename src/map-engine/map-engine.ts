import {
  autoDetectRenderer,
  Container,
  ImageSource,
  Renderer,
  Sprite,
  Texture,
  Ticker,
} from "pixi.js";
import { Viewport } from "pixi-viewport";
import { loadImageBitmap } from "./load-image-bitmap";
import { TileLayer, TileSource } from "./tile-layer";

export type Vector2D = [number, number];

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

export type FogSource = {
  url: string | null;
  opacity: number;
};

/** Long edge of the images shown while tiles are unavailable; fits every GPU's texture limit. */
const MAXIMUM_TEXTURE_SIDE_LENGTH = 4096;
/** Share of the canvas covered by the map in the initial view. */
const FIT_RATIO = 0.95;
const ZOOM_STEP = 1.1;
const ANIMATION_TIME = 200;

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
 * Renders a map with pan and zoom. All positions are in image coordinates,
 * i.e. pixels of the full-resolution map image.
 *
 * Renders only when something changed. Safe to destroy at any time, including
 * while the renderer is initializing.
 */
export class MapEngine {
  private host: HTMLElement;
  private authorization: string | null;
  private renderer: Renderer | null = null;
  private viewport: Viewport | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly ticker = new Ticker();
  private readonly stage = new Container();
  private readonly mapLayer = new Container();
  private readonly fogLayer = new Container();
  private destroyed = false;
  private needsRender = true;

  private mapSource: MapImageSource | null = null;
  private imageSize: Size | null = null;
  private tileLayer: TileLayer | null = null;
  private fallbackImage: StretchedImage | null = null;
  private fallbackRequest: AbortController | null = null;

  private fogSource: FogSource = { url: null, opacity: 1 };
  private fogImage: StretchedImage | null = null;
  private fogImageUrl: string | null = null;
  private fogRequest: AbortController | null = null;

  constructor(host: HTMLElement, options: { authorization: string | null }) {
    this.host = host;
    this.authorization = options.authorization;
    void this.initialize().catch((error) => console.error(error));
  }

  setMapImage(source: MapImageSource) {
    const previous = this.mapSource;
    this.mapSource = source;
    if (this.viewport && !this.destroyed) {
      this.applyMapImage(previous);
    }
  }

  setFog(source: FogSource) {
    const previous = this.fogSource;
    this.fogSource = source;
    if (this.viewport && !this.destroyed) {
      this.applyFog(previous);
    }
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

  /** Converts a position relative to the canvas to image coordinates. */
  screenToImage([x, y]: Vector2D): Vector2D {
    const point = this.viewport?.toWorld(x, y);
    return point ? [point.x, point.y] : [0, 0];
  }

  destroy() {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.viewport = null;
    this.resizeObserver?.disconnect();
    this.fallbackRequest?.abort();
    this.fogRequest?.abort();
    this.ticker.destroy();
    this.tileLayer?.destroy();
    this.fallbackImage?.destroy();
    this.fogImage?.destroy();
    this.stage.destroy({ children: true });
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
    viewport.drag().pinch().wheel().decelerate({ friction: 0.9 });
    viewport.addChild(this.mapLayer, this.fogLayer);
    this.stage.addChild(viewport);
    this.viewport = viewport;

    this.ticker.add(this.renderFrame);
    this.ticker.start();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);

    this.applyMapImage(null);
    this.applyFog(this.fogSource);
  }

  private renderFrame = () => {
    const viewport = this.viewport;
    const renderer = this.renderer;
    if (!viewport || !renderer || (!viewport.dirty && !this.needsRender)) {
      return;
    }
    viewport.dirty = false;
    this.needsRender = false;
    this.tileLayer?.setView(
      viewport.getVisibleBounds(),
      viewport.scale.x * renderer.resolution,
    );
    renderer.render(this.stage);
  };

  private requestRender = () => {
    this.needsRender = true;
  };

  private fitScale(size: Size) {
    const viewport = this.viewport!;
    return Math.min(
      (viewport.screenWidth * FIT_RATIO) / size.width,
      (viewport.screenHeight * FIT_RATIO) / size.height,
    );
  }

  private updateZoomLimits(size: Size) {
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
    viewport.setZoom(this.fitScale(size));
    viewport.moveCenter(size.width / 2, size.height / 2);
    this.syncFog();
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
    if (size) {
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

  private applyFog(previous: FogSource) {
    this.fogLayer.alpha = this.fogSource.opacity;
    if (previous.url !== this.fogSource.url) {
      this.fogRequest?.abort();
      this.fogRequest = null;
    }
    this.syncFog();
  }

  /**
   * Fits the fog to the map, loading it once the map size is known. The
   * previous fog stays visible until its replacement is loaded.
   */
  private syncFog() {
    const url = this.fogSource.url;
    const size = this.imageSize;
    if (!url) {
      this.removeFogImage();
    } else if (size && url !== this.fogImageUrl && !this.fogRequest) {
      void this.loadFog(url);
    }
    if (this.fogImage && size) {
      this.fogImage.setSize(size);
    }
    this.requestRender();
  }

  private removeFogImage() {
    this.fogImage?.destroy();
    this.fogImage = null;
    this.fogImageUrl = null;
  }

  private async loadFog(url: string) {
    const controller = new AbortController();
    this.fogRequest = controller;
    try {
      const { bitmap } = await loadImageBitmap(url, {
        authorization: this.authorization,
        signal: controller.signal,
        maximumSideLength: MAXIMUM_TEXTURE_SIDE_LENGTH,
      });
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      this.removeFogImage();
      this.fogImage = new StretchedImage(bitmap);
      this.fogImageUrl = url;
      this.fogLayer.addChild(this.fogImage.sprite);
      this.syncFog();
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error(error);
      }
    } finally {
      if (this.fogRequest === controller) {
        this.fogRequest = null;
      }
    }
  }
}
