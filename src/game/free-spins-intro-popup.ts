import type { Texture } from 'pixi.js';
import { BannerPopup } from './ui/banner-popup';
import { uiText } from './ui/controls';

export class FreeSpinsIntroPopup extends BannerPopup {
  constructor(texture: Texture, awarded: number) {
    super(texture, { x: 0.487, y: 0.862 });
    this.amount.style.fontSize = 54;
    this.amount.text = String(awarded);

    const hint = uiText('Tap to continue', 24, 0xffffff, true);
    hint.style.stroke = { color: 0x020d32, width: 4 };
    hint.y = this.banner.height / 2 + hint.style.fontSize;
    this.addChild(hint);

    this.accessibleTitle = `${awarded} free spins awarded. Continue`;
    this.on('pointertap', () => this.finish());
  }
}
