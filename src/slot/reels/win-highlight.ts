import { gsap } from 'gsap';
import { Container, Graphics, type Sprite } from 'pixi.js';
import { symbolSize } from './reel';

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

  async play(winners: Sprite[], others: Sprite[]): Promise<void> {
    if (!winners.length) {
      return;
    }

    while (this.frames.length < winners.length) {
      this.frames.push(new WinFrame());
    }

    try {
      const borders = winners.map((symbol, index) => {
        const frame = this.frames[index];
        frame.attach(symbol);
        return frame.border;
      });
      const scales = winners.map((symbol) => symbol.scale);

      await new Promise<void>((resolve, reject) => {
        const timeline = gsap.timeline({
          defaults: { ease: 'sine.inOut' },
          onComplete: resolve,
          onInterrupt: () => reject(new Error('Win highlight interrupted.')),
        });

        timeline
          .to(borders, { alpha: 1, duration: 0.15 }, 0)
          .to(scales, { x: 1.12, y: 1.12, duration: 0.22 }, 0)
          .to(winners, { angle: -3, duration: 0.22 }, 0)
          .to(winners, { angle: 3, duration: 0.28, repeat: 1, yoyo: true })
          .addLabel('restore')
          .to(winners, { angle: 0, duration: 0.22 }, 'restore')
          .to(scales, { x: 1, y: 1, duration: 0.22 }, 'restore')
          .to(borders, { alpha: 0, duration: 0.22 }, 'restore');

        if (others.length) {
          timeline
            .to(others, { alpha: 0.38, duration: 0.18 }, 0)
            .to(others, { alpha: 1, duration: 0.22 }, 'restore');
        }
      });
    } finally {
      winners.forEach((symbol, index) => this.frames[index].detach(symbol));
      for (const symbol of others) {
        symbol.alpha = 1;
      }
    }
  }
}
