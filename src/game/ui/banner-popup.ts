import { Rectangle, Sprite, Text, type Texture } from 'pixi.js';
import { Popup } from '../../core/views/popup';

export abstract class BannerPopup extends Popup {
  protected readonly amount = new Text({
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

  /** Plaque center in normalized texture coordinates. */
  protected constructor(
    texture: Texture,
    panelCenter: { x: number; y: number },
  ) {
    super();
    const banner = new Sprite(texture);
    banner.anchor.set(0.5);
    banner.scale.set(648 / texture.width);
    this.amount.position.set(
      banner.width * (panelCenter.x - banner.anchor.x),
      banner.height * (panelCenter.y - banner.anchor.y),
    );
    this.addChild(banner, this.amount);

    this.hitArea = new Rectangle(-396, -296, 792, 592);
    this.eventMode = 'static';
    this.interactiveChildren = false;
    this.cursor = 'pointer';
    this.accessible = true;
    this.accessibleType = 'button';
  }
}
