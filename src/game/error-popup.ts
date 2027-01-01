import { Graphics } from 'pixi.js';
import { Popup } from '../core/views/popup';
import type { SpinFailure } from './spin-controller';
import { Button, uiText } from './ui/controls';

const messages = {
  request: ['Spin interrupted', 'Retry to continue the same spin.'],
  stop: ['Reel animation interrupted', 'Retry to see the final symbols.'],
  presentation: ['Result display interrupted', 'Retry to replay the result.'],
};

export class ErrorPopup extends Popup {
  constructor(failure: SpinFailure) {
    super();

    const [heading, description] = messages[failure];
    const panel = new Graphics()
      .roundRect(-228, -118, 456, 236, 16)
      .fill(0x20283a)
      .stroke({ width: 2, color: 0x455572 });
    const title = uiText(heading, 28, 0xffe2a6, true);
    title.y = -69;
    const message = uiText(description, 20, 0xffffff);
    message.y = -18;

    const retry = new Button('Retry', `${heading}. ${description}`, 168, {
      accent: true,
    });
    retry.position.set(-84, 26);
    retry.setEnabled(true);
    retry.on('pointertap', () => this.finish());
    this.addChild(panel, title, message, retry);
  }
}
