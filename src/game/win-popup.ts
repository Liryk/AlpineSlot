import { Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import { Popup } from '../core/views/popup';

const creditsFormat = new Intl.NumberFormat('en');

export class WinPopup extends Popup {
  constructor(texture: Texture, win: number) {
    super();

    const banner = new Sprite(texture);
    banner.anchor.set(0.5);
    banner.scale.set(648 / texture.width);

    const amount = new Text({
      text: creditsFormat.format(win),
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
    amount.y = banner.height * 0.31;
    this.addChild(banner, amount);

    this.hitArea = new Rectangle(-396, -296, 792, 592);
    this.eventMode = 'static';
    this.interactiveChildren = false;
    this.cursor = 'pointer';
    this.accessible = true;
    this.accessibleType = 'button';
    this.accessibleTitle = `Won ${amount.text} credits. Continue`;
    this.on('pointertap', () => this.finish());
  }
}
