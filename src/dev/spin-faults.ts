import { Graphics, Rectangle, type Container } from 'pixi.js';
import { Popup } from '../core/views/popup';
import type { ViewStack } from '../core/views/view-stack';
import { SpinConnectionError, type SpinApi } from '../game/api/spin-api';
import { Button, uiText } from '../game/ui/controls';

const options = [
  { label: 'No fault', mode: 'off', attempts: 0 },
  { label: 'Drop one reply', mode: 'drop', attempts: 1 },
  { label: 'Drop all three replies', mode: 'drop', attempts: 3 },
  { label: 'Delay one reply by 5 s', mode: 'delay', attempts: 1 },
  { label: 'Timeout after settlement', mode: 'timeout', attempts: 1 },
] as const;
type Option = (typeof options)[number];

class FaultMenu extends Popup<Option> {
  constructor(selected: Option) {
    super();
    const panel = new Graphics()
      .roundRect(-193, -214, 386, 428, 16)
      .fill(0x20283a);
    const title = uiText('DEV · Next spin', 22, 0xffe2a6, true);
    title.y = -179;
    this.addChild(panel, title);

    for (const [index, option] of options.entries()) {
      const button = new Button(option.label, option.label, 346, {
        accent: option === selected,
        fontSize: 20,
      });
      button.position.set(-173, -148 + index * 70);
      button.setEnabled(true);
      button.on('pointertap', () => this.finish(option));
      this.addChild(button);
    }
  }
}

export function withSpinFaults(
  api: SpinApi,
  balance: Container,
  stack: ViewStack,
  isIdle: () => boolean,
): SpinApi {
  let selected: Option = options[0];
  let remaining = 0;
  // E2E setup must not depend on the time between input events on CI.
  const tapsToOpen = import.meta.env.MODE === 'e2e' ? 1 : 3;
  let taps = 0;
  let lastTap = 0;

  balance.eventMode = 'static';
  balance.hitArea = new Rectangle(-108, -10, 216, 20);
  balance.on('pointertap', (event) => {
    if (event.button !== 0 || !isIdle() || !stack.isEmpty) return;
    const now = performance.now();
    taps = now - lastTap < 400 ? taps + 1 : 1;
    lastTap = now;
    if (taps < tapsToOpen) return;
    taps = 0;
    void stack
      .show(new FaultMenu(selected), (option) => {
        selected = option;
        remaining = option.attempts;
      })
      .catch((error: unknown) => console.error('Fault menu failed.', error));
  });

  return {
    async spin(request) {
      if (!remaining) return api.spin(request);
      const { mode, label } = selected;
      if (--remaining === 0) selected = options[0];
      const result = await api.spin(request);
      console.info('[DEV]', label, request.requestId);
      switch (mode) {
        case 'drop':
          throw new SpinConnectionError('Simulated lost reply');
        case 'delay':
          await new Promise<void>((resolve) => setTimeout(resolve, 5_000));
          console.info('[DEV] Late reply delivered', request.requestId);
          break;
        case 'timeout':
          return new Promise<never>(() => undefined);
      }
      return result;
    },
  };
}
