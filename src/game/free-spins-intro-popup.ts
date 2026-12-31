import type { Texture } from 'pixi.js';
import { BannerPopup } from './ui/banner-popup';

export class FreeSpinsIntroPopup extends BannerPopup {
  constructor(texture: Texture, awarded: number) {
    super(texture, { x: 0.487, y: 0.862 });
    this.amount.style.fontSize = 54;
    this.amount.text = String(awarded);

    this.accessibleTitle = `${awarded} free spins awarded. Continue`;
    this.on('pointertap', () => this.finish());
  }
}
