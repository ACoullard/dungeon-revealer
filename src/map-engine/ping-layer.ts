import { Container, Graphics } from "pixi.js";
import type { Vector2D } from "./fog-operations";

const DURATION = 2000;
const COLOR = 0xff0000;
/** Ring radius in screen pixels at the start and end of the animation. */
const START_RADIUS = 5;
const END_RADIUS = 100;

type Ping = { graphics: Graphics; position: Vector2D; startedAt: number };

/** Expanding rings that mark positions on the map. */
export class PingLayer extends Container {
  private pings: Array<Ping> = [];

  add(position: Vector2D) {
    const graphics = new Graphics();
    this.addChild(graphics);
    this.pings.push({ graphics, position, startedAt: performance.now() });
  }

  get isAnimating() {
    return this.pings.length > 0;
  }

  /** @param pixelSize size of a screen pixel in image coordinates */
  animate(pixelSize: number) {
    const now = performance.now();
    this.pings = this.pings.filter((ping) => {
      const progress = (now - ping.startedAt) / DURATION;
      if (progress >= 1) {
        ping.graphics.destroy();
        return false;
      }
      const radius =
        (START_RADIUS + (END_RADIUS - START_RADIUS) * progress) * pixelSize;
      ping.graphics
        .clear()
        .circle(ping.position[0], ping.position[1], radius * 0.975)
        .stroke({ width: radius * 0.05, color: COLOR, alpha: 1 - progress });
      return true;
    });
  }
}
