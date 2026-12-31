import { gsap } from 'gsap';
import { Container, Graphics, type Sprite } from 'pixi.js';
import { symbolSize } from './reel';

const linePauseSeconds = 0.3;

class WinFrame extends Container {
  private readonly clip = new Graphics()
    .rect(0, 0, symbolSize, symbolSize)
    .fill(0xffffff);
  readonly border = new Graphics();

  constructor() {
    super();
    this.eventMode = 'none';
    const size = symbolSize - 4;
    this.border
      .roundRect(2, 2, size, size, 8)
      .stroke({ width: 10, color: 0xff9800, alpha: 0.3 })
      .roundRect(2, 2, size, size, 8)
      .stroke({ width: 5, color: 0xffb52c })
      .roundRect(2, 2, size, size, 8)
      .stroke({ width: 2, color: 0xfff4b0 });
    this.addChild(this.clip, this.border);
  }

  attach(symbol: Sprite): void {
    if (!symbol.parent) {
      throw new Error('Cannot highlight a detached symbol.');
    }

    this.position.set(symbol.x - symbolSize / 2, symbol.y - symbolSize / 2);
    this.border.alpha = 0;
    symbol.parent.addChild(this);
    symbol.mask = this.clip;
  }

  detach(symbol: Sprite): void {
    symbol.mask = null;
    symbol.scale.set(1);
    symbol.angle = 0;
    this.removeFromParent();
  }
}

export class WinHighlight {
  private readonly frames: WinFrame[] = [];
  private readonly active = new Map<Sprite, WinFrame>();
  private timeline: gsap.core.Timeline | null = null;

  private frameFor(symbol: Sprite): WinFrame {
    const active = this.active.get(symbol);
    if (active) {
      return active;
    }

    const frame = (this.frames[this.active.size] ??= new WinFrame());
    frame.attach(symbol);
    this.active.set(symbol, frame);
    return frame;
  }

  private appendHighlight(
    timeline: gsap.core.Timeline,
    symbols: Sprite[],
  ): void {
    const end = timeline.duration();
    const start = end > 0 ? end + linePauseSeconds : 0;
    const borders = symbols.map((symbol) => this.frameFor(symbol).border);
    const scales = symbols.map((symbol) => symbol.scale);
    timeline
      .to(borders, { alpha: 1, duration: 0.15 }, start)
      .to(scales, { x: 1.12, y: 1.12, duration: 0.22 }, '<')
      .to(symbols, { angle: -3, duration: 0.22 }, '<')
      .to(symbols, { angle: 3, duration: 0.28, repeat: 1, yoyo: true })
      .to(symbols, { angle: 0, duration: 0.22 })
      .to(scales, { x: 1, y: 1, duration: 0.22 }, '<')
      .to(borders, { alpha: 0, duration: 0.22 }, '<');
  }

  async play(lines: Sprite[][]): Promise<void> {
    this.stop();
    const winningLines = lines.filter((line) => line.length > 0);
    if (!winningLines.length) {
      return;
    }

    const defaults = { ease: 'sine.inOut' };
    const timeline = gsap.timeline({ paused: true, defaults });
    this.timeline = timeline;
    try {
      const showAll = winningLines.length > 1;
      if (showAll) {
        this.appendHighlight(timeline, [...new Set(winningLines.flat())]);
      }

      const loop = gsap.timeline({
        repeat: -1,
        repeatDelay: linePauseSeconds,
        defaults,
      });
      timeline.add(loop, showAll ? timeline.duration() + linePauseSeconds : 0);
      for (const symbols of winningLines) {
        this.appendHighlight(loop, symbols);
      }

      // Finish the first pass before the pause between loops.
      await new Promise<void>((resolve, reject) => {
        loop.call(() => {
          if (loop.iteration() === 1) {
            timeline.eventCallback('onInterrupt', null);
            resolve();
          }
        });
        timeline.eventCallback('onInterrupt', () => {
          reject(new Error('Win highlight interrupted.'));
        });
        timeline.play();
      });
    } catch (error) {
      if (this.timeline === timeline) {
        this.stop();
      }
      throw error;
    }
  }

  stop(): void {
    this.timeline?.kill();
    this.timeline = null;
    for (const [symbol, frame] of this.active) {
      frame.detach(symbol);
    }
    this.active.clear();
  }
}
