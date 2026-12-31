import { gsap } from 'gsap';
import { Graphics } from 'pixi.js';
import { SpinButtonState, type SpinControls } from '../spin-controller';
import { Button, uiText } from '../ui/controls';

const holdSeconds = 0.5;
const spinLabel = 'SPIN';
const labels = {
  [SpinButtonState.Ready]: spinLabel,
  [SpinButtonState.AutoSpin]: 'Stop',
  [SpinButtonState.QuickStop]: 'Stop',
  [SpinButtonState.Stopping]: 'Stop',
  [SpinButtonState.Presenting]: spinLabel,
  [SpinButtonState.Retry]: 'Try again',
  [SpinButtonState.InsufficientBalance]: 'Low balance',
};

export class SpinButton extends Button {
  private readonly subtitle = uiText('', 13, 0x413524, true);
  private readonly progress = new Graphics()
    .roundRect(0, 0, 136, 3, 1.5)
    .fill(0xa26215);
  private state = SpinButtonState.Ready;
  private pressedPointer?: number;
  private hold?: gsap.core.Tween;

  constructor() {
    super(spinLabel, spinLabel, 168, { accent: true });
    this.caption.resolution = 2;
    this.subtitle.position.set(this.caption.x, 44);
    this.subtitle.resolution = 2;
    this.progress.position.set(16, 54);
    this.progress.scale.x = 0;
    this.addChild(this.subtitle, this.progress);
    this.once('destroyed', this.cancelPress);
  }

  bind(onSpin: () => void, onHold: () => void): void {
    this.on('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      this.cancelPress();
      this.pressedPointer = event.pointerId;
      if (this.state !== SpinButtonState.Ready) return;
      this.hold = gsap.to(this.progress.scale, {
        x: 1,
        duration: holdSeconds,
        ease: 'none',
        onComplete: () => {
          this.cancelPress();
          onHold();
        },
      });
    });
    this.on('pointerupoutside', this.cancelPress);
    this.on('pointercancel', this.cancelPress);
    this.on('pointerleave', this.cancelPress);
    this.on('pointertap', (event) => {
      event.stopPropagation();
      // Pixi's accessibility layer sends taps without a pointerdown.
      if (
        event.pointerId !== undefined &&
        (event.button !== 0 || event.pointerId !== this.pressedPointer)
      ) {
        return;
      }
      this.cancelPress();
      onSpin();
    });
  }

  private readonly cancelPress = (): void => {
    this.hold?.kill();
    this.hold = undefined;
    this.progress.scale.x = 0;
    this.pressedPointer = undefined;
  };

  update(controls: SpinControls): void {
    const { buttonState, freeSpins, autoSpinsRemaining } = controls;
    if (this.state !== buttonState) this.cancelPress();
    this.state = buttonState;

    let subtitle = '';
    if (freeSpins) {
      subtitle = `FREE SPINS  ${freeSpins.remaining} / ${freeSpins.total}`;
    } else if (buttonState === SpinButtonState.AutoSpin) {
      subtitle = `AUTO SPIN  ${autoSpinsRemaining}`;
    } else if (buttonState === SpinButtonState.Ready) {
      subtitle = 'HOLD FOR AUTO SPIN';
    }

    const label = labels[buttonState];
    this.setLabel(label);
    this.caption.y = subtitle ? 21 : 30;
    this.subtitle.text = subtitle;
    if (subtitle) this.accessibleHint = `${label}. ${subtitle}`;
    this.setEnabled(controls.canPressSpin);
  }
}
