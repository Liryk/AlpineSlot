import type { gsap } from 'gsap';
import { Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import { Popup } from '../core/views/popup';
import { createWinCounter, creditsFormat } from './ui/win-counter';

export class WinPopup extends Popup {
  private readonly counter: gsap.core.Timeline;

  constructor(texture: Texture, win: number) {
    super();

    const banner = new Sprite(texture);
    banner.anchor.set(0.5);
    banner.scale.set(648 / texture.width);
    //TODO remove this shoft and add to source image
    banner.y = -24;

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
    // Both banners have the centre of their amount panel at 81% of the height.
    amount.y = banner.y + banner.height * 0.31;
    this.addChild(banner, amount);
    this.counter = createWinCounter(amount, win, 2);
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
    this.on('pointertap', () => this.finish());
  }

  override open(): Promise<void> {
    this.counter.play();
    return super.open();
  }

  override close(): Promise<void> {
    this.counter.kill();
    return super.close();
  }
}
