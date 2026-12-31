import { gsap } from 'gsap';
import type { Texture } from 'pixi.js';
import { BannerPopup } from './ui/banner-popup';
import { uiText } from './ui/controls';
import { creditsFormat } from './ui/win-counter';

const retriggerHoldSeconds = 1.5;

abstract class FreeSpinsPopup extends BannerPopup {
  protected constructor(texture: Texture, amount: string) {
    super(texture, { x: 0.487, y: 0.862 });
    this.amount.style.fontSize = 54;
    this.amount.text = amount;
    this.on('pointertap', () => this.finish());
  }
}

export class FreeSpinsIntroPopup extends FreeSpinsPopup {
  constructor(texture: Texture, awarded: number) {
    super(texture, String(awarded));
    this.accessibleTitle = `${awarded} free spins awarded. Continue`;
  }
}

export class FreeSpinsRetriggerPopup extends FreeSpinsPopup {
  constructor(texture: Texture, awarded: number) {
    super(texture, `+${awarded}`);
    this.accessibleTitle = `${awarded} additional free spins. Continue`;
  }

  override async open(): Promise<void> {
    await super.open();
    const autoClose = gsap.delayedCall(retriggerHoldSeconds, () => {
      this.finish();
    });
    this.once('destroyed', () => {
      autoClose.kill();
    });
  }
}

export class FreeSpinsSummaryPopup extends FreeSpinsPopup {
  constructor(texture: Texture, totalWin: number) {
    const credits = creditsFormat.format(totalWin);
    super(texture, credits);

    const caption = uiText('TOTAL WIN', 16, 0xffffff, true);
    caption.resolution = 2;
    caption.style.letterSpacing = 2;
    caption.position.set(this.amount.x, this.amount.y - 16);
    this.amount.style.fontSize = 34;
    this.amount.y += 8;
    this.addChild(caption);

    this.accessibleTitle = `Free spins complete. You won ${credits} credits in total. Continue`;
  }
}
