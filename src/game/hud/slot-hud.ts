import { gsap } from 'gsap';
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import type { SpinControls } from '../spin-controller';

const width = 744;
const height = 76;
const buttonHeight = 60;
const creditsFormat = new Intl.NumberFormat('en');

const spinLabels = {
  ready: 'Spin',
  'quick-stop': 'Quick Stop',
  stopping: 'Stopping…',
  presenting: 'Spin',
  retry: 'Try again',
  'insufficient-balance': 'Low balance',
} satisfies Record<SpinControls['buttonState'], string>;

function hudText(
  text: string,
  size: number,
  color: number,
  bold = false,
): Text {
  return new Text({
    text,
    anchor: 0.5,
    style: {
      fontFamily: 'system-ui',
      fontSize: size,
      fontWeight: bold ? '700' : '400',
      fill: color,
    },
  });
}

class HudButton extends Container {
  private readonly caption: Text;

  constructor(
    text: string,
    accessibleTitle: string,
    width: number,
    accent = false,
  ) {
    super();

    const face = new Graphics()
      .roundRect(0, 0, width, buttonHeight, 10)
      .fill(accent ? 0xffe2a6 : 0x303d57);

    this.caption = hudText(
      text,
      accent ? 22 : 28,
      accent ? 0x212a3c : 0xffffff,
      true,
    );
    this.caption.position.set(width / 2, buttonHeight / 2);
    this.hitArea = new Rectangle(0, 0, width, buttonHeight);
    this.interactiveChildren = false;
    this.accessibleChildren = false;
    this.accessibleType = 'button';
    this.accessibleTitle = accessibleTitle;
    this.accessibleHint = accessibleTitle;
    this.addChild(face, this.caption);
    this.setEnabled(false);
  }

  setLabel(text: string): void {
    this.caption.text = text;
    this.accessibleTitle = text;
    this.accessibleHint = text;
  }

  setEnabled(enabled: boolean): void {
    this.eventMode = enabled ? 'static' : 'none';
    this.cursor = enabled ? 'pointer' : 'default';
    this.accessible = enabled;
    this.alpha = enabled ? 1 : 0.5;
  }
}

export class SlotHud extends Container {
  private readonly balance = hudText('', 24, 0xffffff, true);
  private readonly bet = hudText('', 24, 0xffffff, true);
  private readonly win = hudText('', 24, 0xffe2a6, true);
  private readonly decreaseBet = new HudButton('−', 'Decrease bet', 64);
  private readonly increaseBet = new HudButton('+', 'Increase bet', 64);
  private readonly spin = new HudButton('Spin', 'Spin', 168, true);

  constructor() {
    super();

    const background = new Graphics()
      .roundRect(0, 0, width, height, 12)
      .fill(0x20283a);
    const balanceCaption = hudText('Balance', 16, 0xb8c2d6);
    const betCaption = hudText('Bet', 16, 0xb8c2d6);
    const winCaption = hudText('Win', 16, 0xb8c2d6);

    balanceCaption.position.set(82, 23);
    this.balance.position.set(82, 50);
    this.decreaseBet.position.set(164, 8);
    betCaption.position.set(272, 23);
    this.bet.position.set(272, 50);
    this.increaseBet.position.set(316, 8);
    winCaption.position.set(466, 23);
    this.win.position.set(466, 50);
    this.spin.position.set(552, 8);

    this.addChild(
      background,
      balanceCaption,
      this.balance,
      betCaption,
      this.bet,
      this.decreaseBet,
      this.increaseBet,
      winCaption,
      this.win,
      this.spin,
    );
  }

  bindControls(
    onSpin: () => void,
    onBetChange: (direction: -1 | 1) => void,
  ): void {
    this.decreaseBet.on('pointertap', () => onBetChange(-1));
    this.increaseBet.on('pointertap', () => onBetChange(1));
    this.spin.on('pointertap', onSpin);
  }

  highlightWin(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      gsap.to(this.win.scale, {
        x: 1.15,
        y: 1.15,
        duration: 0.15,
        ease: 'sine.inOut',
        repeat: 1,
        yoyo: true,
        onComplete: resolve,
        onInterrupt: () => {
          this.win.scale.set(1);
          reject(new Error('Win highlight interrupted.'));
        },
      });
    });
  }

  updateControls(controls: SpinControls): void {
    this.balance.text = creditsFormat.format(controls.balance);
    this.bet.text = creditsFormat.format(controls.bet);
    this.win.text = creditsFormat.format(controls.win);
    this.decreaseBet.setEnabled(controls.canDecreaseBet);
    this.increaseBet.setEnabled(controls.canIncreaseBet);
    this.spin.setLabel(spinLabels[controls.buttonState]);
    this.spin.setEnabled(
      controls.buttonState === 'ready' ||
        controls.buttonState === 'quick-stop' ||
        controls.buttonState === 'retry',
    );
  }
}
