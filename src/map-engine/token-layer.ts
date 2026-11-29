import {
  Circle,
  Color,
  Container,
  FederatedPointerEvent,
  Graphics,
  ImageSource,
  Point,
  Sprite,
  Text,
  Texture,
} from "pixi.js";
import { adjustLightness, Rgb } from "./color";
import type { Vector2D } from "./fog-operations";
import { isInRectangle } from "./geometry";
import { loadImageBitmap } from "./load-image-bitmap";

export type TokenData = {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** Degrees, clockwise. */
  rotation: number;
  color: string;
  label: string;
  isLocked: boolean;
  isMovableByPlayers: boolean;
  isVisibleForPlayers: boolean;
  imageUrl: string | null;
};

export type TokenDisplayOptions = {
  /** Whether the viewer may move tokens that are not movable by players. */
  isDungeonMaster: boolean;
  selectedIds: ReadonlySet<string>;
  /** Font size of token labels, in image pixels. */
  labelSize: number;
};

export type TokenPosition = { id: string; x: number; y: number };

export type TokenEvents = {
  onTokenSelect?: (id: string, toggle: boolean) => void;
  onTokenContextMenu?: (
    id: string,
    clientPosition: Vector2D,
    imagePosition: Vector2D,
  ) => void;
  /**
   * Called when tokens were dragged: the grabbed one, plus the other movable
   * selected tokens if the grabbed one is selected.
   */
  onTokensMove?: (positions: ReadonlyArray<TokenPosition>) => void;
  /** Called when a token is pressed and held without moving. */
  onTokenHold?: (id: string, position: Vector2D) => void;
};

/** Longer presses are not clicks. */
const MAXIMUM_CLICK_DURATION = 300;
/** Screen pixels the pointer moves before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
export const SELECTION_COLOR = 0xffff00;
const LABEL_BACKGROUND_COLOR = 0xffffff;

type Press = {
  pointerId: number;
  button: number;
  ctrlKey: boolean;
  startedAt: number;
  startScreen: Point;
  /** From the pointer to the token center, in image coordinates. */
  offset: Vector2D;
  /** The tokens moving with the pointer, once the press became a drag. */
  group: Array<TokenView> | null;
  cancelHold: () => void;
};

/** Shares token image textures between tokens. */
class TokenImageCache {
  private entries = new Map<
    string,
    { texture: Promise<Texture | null>; users: number }
  >();

  constructor(private authorization: string | null) {}

  acquire(url: string) {
    let entry = this.entries.get(url);
    if (!entry) {
      entry = {
        texture: loadImageBitmap(url, {
          authorization: this.authorization,
        }).then(
          ({ bitmap }) =>
            new Texture({
              source: new ImageSource({
                resource: bitmap,
                autoGenerateMipmaps: true,
              }),
            }),
          (error) => {
            console.error(error);
            return null;
          },
        ),
        users: 0,
      };
      this.entries.set(url, entry);
    }
    entry.users++;
    return entry.texture;
  }

  release(url: string) {
    const entry = this.entries.get(url);
    if (!entry || --entry.users > 0) {
      return;
    }
    this.entries.delete(url);
    void entry.texture.then((texture) => texture?.destroy(true));
  }

  destroy() {
    for (const entry of this.entries.values()) {
      void entry.texture.then((texture) => texture?.destroy(true));
    }
    this.entries.clear();
  }
}

class TokenView extends Container {
  data: TokenData;
  private body = new Graphics();
  private selection = new Graphics();
  private imageMask = new Graphics();
  private image: Sprite | null = null;
  private imageUrl: string | null = null;
  private labelBackground = new Graphics();
  private labelText = new Text({
    text: "",
    anchor: 0.5,
    style: {
      fontFamily: "Roboto, Helvetica, Arial, sans-serif",
      fontWeight: "bold",
      fill: 0x000000,
    },
  });
  private isHovered = false;
  private isSelected = false;
  private canMove = false;
  private labelSize = 12;
  press: Press | null = null;
  /** Position when a drag of this token started; `null` unless it is being dragged. */
  dragOrigin: Point | null = null;

  constructor(
    data: TokenData,
    private images: TokenImageCache,
    private onChange: () => void,
  ) {
    super();
    this.data = data;
    this.eventMode = "static";
    this.addChild(
      this.body,
      this.imageMask,
      this.selection,
      this.labelBackground,
      this.labelText,
    );
    this.on("pointerover", () => this.setHovered(true));
    this.on("pointerout", () => this.setHovered(false));
  }

  update(data: TokenData, options: TokenDisplayOptions) {
    this.data = data;
    this.isSelected = options.selectedIds.has(data.id);
    this.canMove =
      (options.isDungeonMaster || data.isMovableByPlayers) && !data.isLocked;
    this.labelSize = options.labelSize;
    if (!this.dragOrigin) {
      this.position.set(data.x, data.y);
    }
    if (data.imageUrl !== this.imageUrl) {
      this.setImage(data.imageUrl);
    }
    this.redraw();
  }

  setLabelResolution(resolution: number) {
    if (this.labelText.resolution !== resolution) {
      this.labelText.resolution = resolution;
    }
  }

  override destroy() {
    if (this.imageUrl) {
      this.images.release(this.imageUrl);
    }
    super.destroy({ children: true });
  }

  private setHovered(isHovered: boolean) {
    this.isHovered = isHovered;
    this.redraw();
    this.onChange();
  }

  private setImage(url: string | null) {
    if (this.imageUrl) {
      this.images.release(this.imageUrl);
    }
    this.image?.destroy();
    this.image = null;
    this.imageUrl = url;
    if (!url) {
      return;
    }
    void this.images.acquire(url).then((texture) => {
      if (!texture || this.destroyed || this.imageUrl !== url) {
        return;
      }
      this.image = new Sprite({ texture, anchor: 0.5 });
      this.image.mask = this.imageMask;
      this.addChildAt(this.image, 1);
      this.redraw();
      this.onChange();
    });
  }

  private redraw() {
    const { radius, rotation, label, isVisibleForPlayers } = this.data;
    const alpha = isVisibleForPlayers ? 1 : 0.5;
    const [r, g, b] = new Color(this.data.color).toRgbArray();
    const baseColor: Rgb = [r, g, b];
    const color =
      this.isHovered && this.canMove
        ? adjustLightness(baseColor, 0.1)
        : baseColor;
    const hasImage = this.image !== null;

    this.hitArea = new Circle(0, 0, radius);
    this.cursor = this.canMove ? "pointer" : "default";

    this.body.clear();
    if (!hasImage) {
      this.body
        .circle(0, 0, radius)
        .fill({ color, alpha })
        .circle(0, 0, radius * 0.975)
        .stroke({
          width: radius * 0.05,
          color: adjustLightness(color, -0.1),
          alpha,
        });
    }

    // Unless it masks an image, the mask would be drawn.
    this.imageMask.clear();
    if (this.image) {
      this.imageMask.circle(0, 0, radius).fill(0xffffff);
      this.image.width = radius * 2;
      this.image.height = radius * 2;
      this.image.rotation = (rotation * Math.PI) / 180;
      this.image.alpha = this.isHovered && this.canMove ? alpha + 0.1 : alpha;
    }

    this.selection.clear();
    if (this.isSelected) {
      this.selection
        .circle(0, 0, radius * 0.975)
        .stroke({ width: radius * 0.05, color: SELECTION_COLOR });
    }

    this.labelText.visible = label !== "";
    this.labelBackground.clear();
    if (label === "") {
      return;
    }
    this.labelText.text = label;
    this.labelText.style.fontSize = this.labelSize;
    // Labels of image tokens are shown below the image, on a background.
    this.labelText.position.set(
      0,
      hasImage ? radius + this.labelSize * 0.8 : 0,
    );
    if (hasImage) {
      const padding = this.labelSize * 0.2;
      this.labelBackground
        .rect(
          -this.labelText.width / 2 - padding,
          this.labelText.y - this.labelText.height / 2,
          this.labelText.width + padding * 2,
          this.labelText.height,
        )
        .fill(LABEL_BACKGROUND_COLOR);
    }
  }

  get isMovable() {
    return this.canMove;
  }
}

/** Renders the tokens of a map and handles selecting, moving and context menus. */
export class TokenLayer extends Container {
  private views = new Map<string, TokenView>();
  private images: TokenImageCache;
  private events: TokenEvents = {};
  private selectedIds: ReadonlySet<string> = new Set();
  private resolution = 1;
  private onChange: () => void;
  private toImage: (point: Point) => Vector2D;

  constructor(params: {
    authorization: string | null;
    onChange: () => void;
    /** Converts a screen position to image coordinates. */
    toImage: (point: Point) => Vector2D;
  }) {
    super();
    this.images = new TokenImageCache(params.authorization);
    this.onChange = params.onChange;
    this.toImage = params.toImage;
  }

  setEvents(events: TokenEvents) {
    this.events = events;
  }

  setTokens(tokens: ReadonlyArray<TokenData>, options: TokenDisplayOptions) {
    this.selectedIds = options.selectedIds;
    const ids = new Set(tokens.map((token) => token.id));
    for (const [id, view] of this.views) {
      if (!ids.has(id)) {
        view.destroy();
        this.views.delete(id);
      }
    }
    tokens.forEach((token, index) => {
      let view = this.views.get(token.id);
      if (!view) {
        view = this.createView(token);
        this.views.set(token.id, view);
      }
      view.update(token, options);
      this.setChildIndex(view, Math.min(index, this.children.length - 1));
    });
    this.onChange();
  }

  /** @param resolution device pixels per image pixel */
  setResolution(resolution: number) {
    // Re-render labels only when the zoom changes by a factor of two.
    const bucket = 2 ** Math.ceil(Math.log2(Math.max(1, resolution)));
    if (bucket === this.resolution) {
      return;
    }
    this.resolution = Math.min(bucket, 16);
    for (const view of this.views.values()) {
      view.setLabelResolution(this.resolution);
    }
  }

  /** Ids of the tokens whose centers lie in the rectangle spanned by two opposite corners. */
  idsInRectangle(from: Vector2D, to: Vector2D): Array<string> {
    return Array.from(this.views.values())
      .filter(({ data }) => isInRectangle([data.x, data.y], from, to))
      .map(({ data }) => data.id);
  }

  override destroy() {
    for (const view of this.views.values()) {
      view.destroy();
    }
    this.views.clear();
    this.images.destroy();
    super.destroy({ children: true });
  }

  private createView(token: TokenData) {
    const view = new TokenView(token, this.images, this.onChange);
    view.setLabelResolution(this.resolution);
    view.on("pointerdown", (event) => this.onPointerDown(view, event));
    view.on("globalpointermove", (event) => this.onPointerMove(view, event));
    view.on("pointerup", (event) => this.onPointerUp(view, event));
    view.on("pointerupoutside", (event) => this.onPointerUp(view, event));
    this.addChild(view);
    return view;
  }

  private onPointerDown(view: TokenView, event: FederatedPointerEvent) {
    // Keeps the map from panning and tools from acting under the token.
    event.stopPropagation();
    if (view.press) {
      return;
    }
    const [x, y] = this.toImage(event.global);
    const holdTimeout = setTimeout(
      () => this.events.onTokenHold?.(view.data.id, [x, y]),
      MAXIMUM_CLICK_DURATION,
    );
    view.press = {
      pointerId: event.pointerId,
      button: event.button,
      ctrlKey: event.ctrlKey || event.metaKey,
      startedAt: performance.now(),
      startScreen: event.global.clone(),
      offset: [view.data.x - x, view.data.y - y],
      group: null,
      cancelHold: () => clearTimeout(holdTimeout),
    };
  }

  private onPointerMove(view: TokenView, event: FederatedPointerEvent) {
    const press = view.press;
    if (!press || press.pointerId !== event.pointerId) {
      return;
    }
    if (!press.group) {
      const distance = Math.hypot(
        event.global.x - press.startScreen.x,
        event.global.y - press.startScreen.y,
      );
      if (distance < DRAG_THRESHOLD) {
        return;
      }
      press.cancelHold();
      if (press.button !== 0 || !view.isMovable) {
        return;
      }
      press.group = this.dragGroup(view);
      for (const member of press.group) {
        member.dragOrigin = member.position.clone();
      }
    }
    const [x, y] = this.toImage(event.global);
    const origin = view.dragOrigin!;
    const deltaX = x + press.offset[0] - origin.x;
    const deltaY = y + press.offset[1] - origin.y;
    for (const member of press.group) {
      if (member.destroyed) {
        continue;
      }
      member.position.set(
        member.dragOrigin!.x + deltaX,
        member.dragOrigin!.y + deltaY,
      );
    }
    this.onChange();
  }

  /** Dragging a selected token moves all movable selected tokens. */
  private dragGroup(view: TokenView) {
    if (!this.selectedIds.has(view.data.id)) {
      return [view];
    }
    return Array.from(this.views.values()).filter(
      (member) => member.isMovable && this.selectedIds.has(member.data.id),
    );
  }

  private onPointerUp(view: TokenView, event: FederatedPointerEvent) {
    const press = view.press;
    if (!press || press.pointerId !== event.pointerId) {
      return;
    }
    view.press = null;
    press.cancelHold();
    if (press.group) {
      const group = press.group.filter((member) => !member.destroyed);
      for (const member of group) {
        member.dragOrigin = null;
      }
      this.events.onTokensMove?.(
        group.map((member) => ({
          id: member.data.id,
          x: member.x,
          y: member.y,
        })),
      );
      return;
    }
    if (performance.now() - press.startedAt > MAXIMUM_CLICK_DURATION) {
      return;
    }
    if (press.button === 2) {
      this.events.onTokenContextMenu?.(
        view.data.id,
        [event.clientX, event.clientY],
        this.toImage(event.global),
      );
    } else if (press.button === 0) {
      this.events.onTokenSelect?.(view.data.id, press.ctrlKey);
    }
  }
}
