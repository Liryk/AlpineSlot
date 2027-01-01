import { Graphics, Sprite, type Texture } from 'pixi.js';
import { Popup } from '../core/views/popup';
import { Button, uiText } from './ui/controls';

const panelWidth = 744;
const panelHeight = 568;

export class PaytablePopup extends Popup {
  constructor(texture: Texture) {
    super();

    const panel = new Graphics()
      .roundRect(-panelWidth / 2, -panelHeight / 2, panelWidth, panelHeight, 16)
      .fill(0x20283a);
    const title = uiText('Paytable', 28, 0xffe2a6, true);
    title.anchor.x = 0;
    title.position.set(-346, -246);

    const close = new Button('×', 'Close paytable', 60, {
      accent: true,
      fontSize: 32,
    });
    close.position.set(300, -276);
    close.setEnabled(true);
    close.on('pointertap', () => this.finish());

    const chart = new Sprite(texture);
    chart.anchor.set(0.5);
    chart.y = 32;
    chart.scale.set(Math.min(720 / texture.width, 480 / texture.height));
    this.addChild(panel, title, chart, close);
  }

  override fit(width: number, height: number): number {
    return Math.min(width / (panelWidth + 48), height / (panelHeight + 24));
  }
}
