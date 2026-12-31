import type { gsap } from 'gsap';
import type { Texture } from 'pixi.js';
import { BannerPopup } from './ui/banner-popup';
import { createWinCounter, creditsFormat } from './ui/win-counter';

const countDuration = 2;
const finalAmountHold = 1.5;

export class WinPopup extends BannerPopup {
  private readonly counter: gsap.core.Timeline;

  constructor(texture: Texture, win: number) {
    super(texture, { x: 0.5, y: 0.705 });
    this.counter = createWinCounter(this.amount, win, countDuration, '').call(
      () => this.finish(),
      [],
      countDuration + finalAmountHold,
    );
    this.once('destroyed', () => {
      this.counter.kill();
    });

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
