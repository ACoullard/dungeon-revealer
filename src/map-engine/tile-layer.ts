import { Container, ImageSource, Rectangle, Sprite, Texture } from "pixi.js";
import { loadImageBitmap } from "./load-image-bitmap";

export type TileSource = {
  baseUrl: string;
  width: number;
  height: number;
  tileSize: number;
  overlap: number;
  minLevel: number;
  maxLevel: number;
  format: string;
};

type TileAddress = { level: number; column: number; row: number };

type LoadedTile = TileAddress & {
  sprite: Sprite;
  bitmap: ImageBitmap;
  lastUsed: number;
};

const MAXIMUM_CONCURRENT_REQUESTS = 6;
const MAXIMUM_CACHED_TILES = 256;
const RETRY_DELAY = 10_000;

const tileKey = ({ level, column, row }: TileAddress) =>
  `${level}/${column}_${row}`;

/**
 * Renders a DeepZoom pyramid in image coordinates. Loads the tiles of the
 * level matching the zoom, and shows coarser tiles until they arrive.
 */
export class TileLayer extends Container {
  private source: TileSource;
  private authorization: string | null;
  private onChange: () => void;
  private levelContainers: Array<Container> = [];
  private tiles = new Map<string, LoadedTile>();
  private requests = new Map<string, AbortController>();
  private queue: Array<TileAddress> = [];
  private failedAt = new Map<string, number>();
  private view: { bounds: Rectangle; resolution: number } | null = null;
  private frame = 0;

  constructor(params: {
    source: TileSource;
    authorization: string | null;
    onChange: () => void;
  }) {
    super();
    this.source = params.source;
    this.authorization = params.authorization;
    this.onChange = params.onChange;
    for (
      let level = this.source.minLevel;
      level <= this.source.maxLevel;
      level++
    ) {
      const container = new Container();
      this.levelContainers.push(container);
      this.addChild(container);
    }
  }

  /** Whether the coarsest level, which covers the whole image, is loaded. */
  get isBaseLoaded() {
    return this.tilesInBounds(this.source.minLevel, this.fullBounds()).every(
      (address) => this.tiles.has(tileKey(address)),
    );
  }

  /**
   * @param bounds visible area in image coordinates
   * @param resolution device pixels per image pixel
   */
  setView(bounds: Rectangle, resolution: number) {
    this.view = { bounds, resolution };
    this.frame++;
    const level = this.levelForResolution(resolution);
    const wanted = [
      ...this.tilesInBounds(this.source.minLevel, this.fullBounds()),
      ...(level === this.source.minLevel
        ? []
        : this.tilesInBounds(level, bounds)),
    ];
    const wantedKeys = new Set(wanted.map(tileKey));

    for (const [key, controller] of this.requests) {
      if (!wantedKeys.has(key)) {
        controller.abort();
        this.requests.delete(key);
      }
    }

    const center = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    };
    const now = performance.now();
    this.queue = wanted
      .filter((address) => {
        const key = tileKey(address);
        const failedAt = this.failedAt.get(key);
        return (
          !this.tiles.has(key) &&
          !this.requests.has(key) &&
          (failedAt === undefined || now - failedAt > RETRY_DELAY)
        );
      })
      .sort(
        (a, b) =>
          a.level - b.level ||
          this.distanceToTile(a, center) - this.distanceToTile(b, center),
      );
    this.pump();
    this.updateVisibility();
  }

  override destroy() {
    for (const controller of this.requests.values()) {
      controller.abort();
    }
    this.requests.clear();
    for (const tile of this.tiles.values()) {
      this.disposeTile(tile);
    }
    this.tiles.clear();
    super.destroy({ children: true });
  }

  private levelForResolution(resolution: number) {
    // Slightly prefer the coarser level, so a level is not loaded for a few percent of sharpness.
    const level =
      this.source.maxLevel + Math.ceil(Math.log2(resolution) - 0.15);
    return Math.min(
      this.source.maxLevel,
      Math.max(this.source.minLevel, level),
    );
  }

  private levelScale(level: number) {
    return 2 ** (this.source.maxLevel - level);
  }

  private fullBounds() {
    return new Rectangle(0, 0, this.source.width, this.source.height);
  }

  private tilesInBounds(level: number, bounds: Rectangle) {
    const span = this.source.tileSize * this.levelScale(level);
    const columns = Math.ceil(this.source.width / span);
    const rows = Math.ceil(this.source.height / span);
    const firstColumn = Math.max(0, Math.floor(bounds.left / span));
    const lastColumn = Math.min(columns - 1, Math.floor(bounds.right / span));
    const firstRow = Math.max(0, Math.floor(bounds.top / span));
    const lastRow = Math.min(rows - 1, Math.floor(bounds.bottom / span));

    const addresses: Array<TileAddress> = [];
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        addresses.push({ level, column, row });
      }
    }
    return addresses;
  }

  private distanceToTile(
    address: TileAddress,
    point: { x: number; y: number },
  ) {
    const span = this.source.tileSize * this.levelScale(address.level);
    return Math.hypot(
      (address.column + 0.5) * span - point.x,
      (address.row + 0.5) * span - point.y,
    );
  }

  private pump() {
    while (
      this.requests.size < MAXIMUM_CONCURRENT_REQUESTS &&
      this.queue.length > 0
    ) {
      const address = this.queue.shift()!;
      void this.load(address);
    }
  }

  private async load(address: TileAddress) {
    const key = tileKey(address);
    const controller = new AbortController();
    this.requests.set(key, controller);
    try {
      const { bitmap } = await loadImageBitmap(
        `${this.source.baseUrl}/${key}.${this.source.format}`,
        { authorization: this.authorization, signal: controller.signal },
      );
      if (controller.signal.aborted) {
        bitmap.close();
        return;
      }
      this.addTile(address, bitmap);
      this.failedAt.delete(key);
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error(error);
        this.failedAt.set(key, performance.now());
      }
    } finally {
      if (this.requests.get(key) === controller) {
        this.requests.delete(key);
      }
      if (!this.destroyed) {
        this.pump();
      }
    }
  }

  private addTile(address: TileAddress, bitmap: ImageBitmap) {
    const scale = this.levelScale(address.level);
    const { tileSize, overlap } = this.source;
    const texture = new Texture({
      source: new ImageSource({
        resource: bitmap,
        autoGenerateMipmaps: true,
        scaleMode: "linear",
      }),
    });
    const sprite = new Sprite(texture);
    // Tiles include `overlap` pixels of their left and top neighbours.
    sprite.position.set(
      (address.column * tileSize - (address.column > 0 ? overlap : 0)) * scale,
      (address.row * tileSize - (address.row > 0 ? overlap : 0)) * scale,
    );
    sprite.scale.set(scale);
    this.levelContainers[address.level - this.source.minLevel].addChild(sprite);
    this.tiles.set(tileKey(address), {
      ...address,
      sprite,
      bitmap,
      lastUsed: this.frame,
    });
    this.updateVisibility();
    this.evict();
    this.onChange();
  }

  private updateVisibility() {
    if (!this.view) {
      return;
    }
    const level = this.levelForResolution(this.view.resolution);
    const visibleKeys = new Set<string>();
    for (let current = this.source.minLevel; current <= level; current++) {
      const bounds =
        current === this.source.minLevel ? this.fullBounds() : this.view.bounds;
      for (const address of this.tilesInBounds(current, bounds)) {
        visibleKeys.add(tileKey(address));
      }
    }
    for (const [key, tile] of this.tiles) {
      tile.sprite.visible = visibleKeys.has(key);
      if (tile.sprite.visible) {
        tile.lastUsed = this.frame;
      }
    }
  }

  private evict() {
    if (this.tiles.size <= MAXIMUM_CACHED_TILES) {
      return;
    }
    const candidates = [...this.tiles.entries()]
      .filter(([, tile]) => !tile.sprite.visible)
      .sort(([, a], [, b]) => a.lastUsed - b.lastUsed);
    for (const [key, tile] of candidates.slice(
      0,
      this.tiles.size - MAXIMUM_CACHED_TILES,
    )) {
      this.disposeTile(tile);
      this.tiles.delete(key);
    }
  }

  private disposeTile(tile: LoadedTile) {
    tile.sprite.destroy({ texture: true, textureSource: true });
    tile.bitmap.close();
  }
}
