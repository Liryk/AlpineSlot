import type { gsap } from 'gsap';
import { Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import { Popup } from '../core/views/popup';
import { createWinCounter, creditsFormat } from './ui/win-counter';

const countDuration = 2;
const finalAmountHold = 1.5;

export class WinPopup extends Popup {
  private readonly counter: gsap.core.Timeline;

  constructor(texture: Texture, win: number) {
    super();

    const banner = new Sprite(texture);
    banner.anchor.set(0.5);
    banner.scale.set(648 / texture.width);

    const amount = new Text({
      anchor: 0.5,
      resolution: 2,
      style: {
        fontFamily: 'system-ui',
        fontSize: 60,
        fontWeight: '900',
        fill: 0xffe6a3,
        stroke: { color: 0x020d32, width: 4 },
      },
    });
    // Both PNGs place the amount panel at 70.5% of the image height.
    amount.y = banner.height * (0.705 - banner.anchor.y);
    this.addChild(banner, amount);
    this.counter = createWinCounter(amount, win, countDuration, '').call(
      () => this.finish(),
      [],
      countDuration + finalAmountHold,
    );
    this.once('destroyed', () => {
      this.counter.kill();
    });

    this.hitArea = new Rectangle(-396, -296, 792, 592);
    this.eventMode = 'static';
    this.interactiveChildren = false;
    this.cursor = 'pointer';
    this.accessible = true;
    this.accessibleType = 'button';
    this.accessibleTitle = `Won ${creditsFormat.format(win)} credits. Continue`;
    this.on('pointertap', () => {
      if (this.state !== 'Active') return;
      if (this.counter.time() < countDuration) {
        this.counter.time(countDuration, false);
        return;
      }
      this.finish();
    });
  }

  override async open(): Promise<void> {
    await super.open();
    this.counter.play();
  }

  override close(): Promise<void> {
    this.counter.kill();
    return super.close();
  }
}
