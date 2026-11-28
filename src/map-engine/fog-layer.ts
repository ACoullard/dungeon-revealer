import {
  Container,
  Graphics,
  ImageSource,
  Renderer,
  RenderTexture,
  Sprite,
  Texture,
} from "pixi.js";
import {
  BrushShape,
  calculateOptimalRhombus,
  FogMode,
} from "../canvas-draw-utilities";
import type { FogOperation, Vector2D } from "./fog-operations";
import type {
  FogWorkerRequest,
  FogWorkerResponse,
} from "./fog-worker-protocol";

type Size = { width: number; height: number };

/** Long edge of the fog texture; the fog of smaller maps has the map's size. */
const MAXIMUM_FOG_SIDE_LENGTH = 4096;

const FOG_COLOR = 0x000000;

const fogSizeFor = (imageSize: Size): Size => {
  const scale = Math.min(
    1,
    MAXIMUM_FOG_SIDE_LENGTH / Math.max(imageSize.width, imageSize.height),
  );
  return {
    width: Math.max(1, Math.round(imageSize.width * scale)),
    height: Math.max(1, Math.round(imageSize.height * scale)),
  };
};

const drawOperation = (
  graphics: Graphics,
  operation: FogOperation,
  size: Size,
) => {
  graphics.blendMode = operation.mode === FogMode.clear ? "erase" : "normal";
  switch (operation.type) {
    case "dot": {
      const [x, y] = operation.at;
      if (operation.shape === BrushShape.circle) {
        graphics.circle(x, y, operation.size / 2);
      } else {
        graphics.rect(
          x - operation.size / 2,
          y - operation.size / 2,
          operation.size,
          operation.size,
        );
      }
      graphics.fill(FOG_COLOR);
      return;
    }
    case "line": {
      const { from, to } = operation;
      if (operation.shape === BrushShape.circle) {
        graphics
          .moveTo(...from)
          .lineTo(...to)
          .stroke({
            width: operation.size,
            cap: "round",
            join: "round",
            color: FOG_COLOR,
          });
        return;
      }
      graphics
        .rect(
          to[0] - operation.size / 2,
          to[1] - operation.size / 2,
          operation.size,
          operation.size,
        )
        .fill(FOG_COLOR);
      const rhombus = calculateOptimalRhombus(from, to, operation.size);
      if (rhombus) {
        graphics.poly(rhombus.flat()).fill(FOG_COLOR);
      }
      return;
    }
    case "rectangle": {
      const [x1, y1] = operation.from;
      const [x2, y2] = operation.to;
      graphics
        .rect(
          Math.min(x1, x2),
          Math.min(y1, y2),
          Math.abs(x2 - x1),
          Math.abs(y2 - y1),
        )
        .fill(FOG_COLOR);
      return;
    }
    case "fill": {
      graphics.rect(0, 0, size.width, size.height).fill(FOG_COLOR);
      return;
    }
  }
};

/**
 * The fog drawn on top of the map. The visible fog lives in a texture on the
 * GPU; a worker replays every edit on a canvas, from which the fog is encoded.
 */
export class FogLayer {
  readonly sprite: Sprite;
  private renderer: Renderer;
  private authorization: string | null;
  private onChange: () => void;
  private worker: Worker;
  private texture: RenderTexture | null = null;
  private fogSize: Size | null = null;
  private imageSize: Size | null = null;
  private graphics = new Graphics();
  // Blend modes only apply below the root of a render call.
  private graphicsRoot = new Container({ children: [this.graphics] });
  private url: string | null = null;
  private loadController: AbortController | null = null;
  private loaded: Promise<void> | null = null;
  private isLoaded = false;
  private nextRequestId = 0;
  private pendingRequests = new Map<
    number,
    (response: FogWorkerResponse) => void
  >();

  constructor(params: {
    renderer: Renderer;
    authorization: string | null;
    onChange: () => void;
  }) {
    this.renderer = params.renderer;
    this.authorization = params.authorization;
    this.onChange = params.onChange;
    this.sprite = new Sprite();
    this.sprite.visible = false;
    this.worker = new Worker(new URL("./fog.worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = (event: MessageEvent<FogWorkerResponse>) => {
      this.pendingRequests.get(event.data.id)?.(event.data);
      this.pendingRequests.delete(event.data.id);
    };
  }

  /** Whether the fog is loaded and can be edited. */
  get isReady() {
    return this.isLoaded;
  }

  /** Fog pixels per image pixel. */
  get scale() {
    return this.fogSize && this.imageSize
      ? this.fogSize.width / this.imageSize.width
      : 1;
  }

  imageToFog([x, y]: Vector2D): Vector2D {
    return [x * this.scale, y * this.scale];
  }

  /**
   * Loads the fog image for a map of the given size; `null` starts without
   * fog. The current fog stays visible until the new one is loaded.
   */
  load(url: string | null, imageSize: Size) {
    if (
      url === this.url &&
      imageSize.width === this.imageSize?.width &&
      imageSize.height === this.imageSize?.height &&
      this.loaded
    ) {
      return this.loaded;
    }
    this.url = url;
    this.imageSize = imageSize;
    this.isLoaded = false;
    this.loadController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.loaded = this.fetchAndLoad(url, imageSize, controller.signal).catch(
      (error) => {
        if (!controller.signal.aborted) {
          console.error(error);
        }
      },
    );
    return this.loaded;
  }

  apply(operations: Array<FogOperation>) {
    if (!this.isLoaded || !this.texture || !this.fogSize) {
      return;
    }
    for (const operation of operations) {
      this.graphics.clear();
      drawOperation(this.graphics, operation, this.fogSize);
      this.renderer.render({
        container: this.graphicsRoot,
        target: this.texture,
        clear: false,
      });
    }
    this.post({ type: "apply", operations });
    this.onChange();
  }

  /** Encodes the fog as PNG, including all edits applied so far. */
  async exportImage(): Promise<Blob> {
    await this.loaded;
    const response = await this.request({
      type: "export",
      id: this.nextRequestId++,
    });
    if (response.type !== "exported") {
      throw new Error("Failed to export the fog.");
    }
    return response.image;
  }

  destroy() {
    this.loadController?.abort();
    this.worker.terminate();
    this.graphicsRoot.destroy({ children: true });
    this.sprite.destroy();
    this.texture?.destroy(true);
  }

  private async fetchAndLoad(
    url: string | null,
    imageSize: Size,
    signal: AbortSignal,
  ) {
    let image: Blob | null = null;
    if (url) {
      const response = await fetch(url, {
        signal,
        headers: this.authorization
          ? { Authorization: `Bearer ${this.authorization}` }
          : undefined,
      });
      // Maps without saved fog respond with 404.
      if (response.ok) {
        image = await response.blob();
      } else if (response.status !== 404) {
        throw new Error(`Failed to load '${url}': ${response.status}`);
      }
    }

    const fogSize = fogSizeFor(imageSize);
    const response = await this.request({
      type: "load",
      id: this.nextRequestId++,
      ...fogSize,
      image,
    });
    if (response.type !== "loaded") {
      throw new Error(
        response.type === "error" ? response.message : "Unexpected response.",
      );
    }
    if (signal.aborted) {
      response.bitmap.close();
      return;
    }
    this.show(response.bitmap, fogSize, imageSize);
    this.isLoaded = true;
  }

  private show(bitmap: ImageBitmap, fogSize: Size, imageSize: Size) {
    if (
      !this.texture ||
      this.texture.width !== fogSize.width ||
      this.texture.height !== fogSize.height
    ) {
      this.texture?.destroy(true);
      this.texture = RenderTexture.create({
        ...fogSize,
        antialias: true,
      });
      this.sprite.texture = this.texture;
    }
    this.fogSize = fogSize;

    const image = new Sprite(
      new Texture({ source: new ImageSource({ resource: bitmap }) }),
    );
    const container = new Container();
    container.addChild(image);
    this.renderer.render({
      container,
      target: this.texture,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
    container.destroy({ children: true, texture: true, textureSource: true });
    bitmap.close();

    this.sprite.width = imageSize.width;
    this.sprite.height = imageSize.height;
    this.sprite.visible = true;
    this.onChange();
  }

  private post(request: FogWorkerRequest) {
    this.worker.postMessage(request);
  }

  private request(request: FogWorkerRequest & { id: number }) {
    return new Promise<FogWorkerResponse>((resolve) => {
      this.pendingRequests.set(request.id, resolve);
      this.post(request);
    });
  }
}
