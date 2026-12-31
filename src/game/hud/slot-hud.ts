import { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import type { SpinControls } from '../spin-controller';
import { Button, uiText } from '../ui/controls';

const width = 744;
const height = 76;
const creditsFormat = new Intl.NumberFormat('en');

const spinLabels = {
  ready: 'Spin',
  'quick-stop': 'Quick Stop',
  stopping: 'Stopping…',
  presenting: 'Spin',
  retry: 'Try again',
  'insufficient-balance': 'Low balance',
} satisfies Record<SpinControls['buttonState'], string>;

export class SlotHud extends Container {
  private readonly paytable = new Button('Paytable', 'Paytable', 108, {
    fontSize: 20,
  });
  private readonly balance = uiText('', 24, 0xffffff, true);
  private readonly bet = uiText('', 24, 0xffffff, true);
  private readonly win = uiText('0', 24, 0xffe2a6, true);
  private winTarget = 0;
  private winTween?: gsap.core.Tween;
  private readonly decreaseBet = new Button('−', 'Decrease bet', 56);
  private readonly increaseBet = new Button('+', 'Increase bet', 56);
  private readonly spin = new Button('Spin', 'Spin', 168, { accent: true });

  constructor() {
    super();
    this.once('destroyed', () => {
      this.winTween?.kill();
    });

    const background = new Graphics()
      .roundRect(0, 0, width, height, 12)
      .fill(0x20283a);
    const balanceCaption = uiText('Balance', 16, 0xb8c2d6);
    const betCaption = uiText('Bet', 16, 0xb8c2d6);
    const winCaption = uiText('Win', 16, 0xb8c2d6);

    this.paytable.position.set(12, 8);
    balanceCaption.position.set(182, 23);
    this.balance.position.set(182, 50);
    this.decreaseBet.position.set(244, 8);
    betCaption.position.set(340, 23);
    this.bet.position.set(340, 50);
    this.increaseBet.position.set(380, 8);
    winCaption.position.set(500, 23);
    this.win.position.set(500, 50);
    this.spin.position.set(564, 8);

    this.addChild(
      background,
      this.paytable,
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
    onPaytable: () => void,
  ): void {
    this.paytable.on('pointertap', onPaytable);
    this.decreaseBet.on('pointertap', () => onBetChange(-1));
    this.increaseBet.on('pointertap', () => onBetChange(1));
    this.spin.on('pointertap', onSpin);
  }

  private updateWin(amount: number): void {
    if (amount === this.winTarget) return;

    this.winTween?.kill();
    this.winTween = undefined;
    this.winTarget = amount;
    this.win.text = '0';
    if (amount === 0) return;

    const counter = { value: 0 };
    this.winTween = gsap.to(counter, {
      value: amount,
      duration: 1,
      ease: 'sine.out',
      onUpdate: () => {
        this.win.text = creditsFormat.format(Math.floor(counter.value));
      },
      onComplete: () => {
        this.winTween = undefined;
      },
    });
  }

  updateControls(controls: SpinControls): void {
    this.balance.text = creditsFormat.format(controls.balance);
    this.bet.text = creditsFormat.format(controls.bet);
    this.updateWin(controls.win);
    this.paytable.setEnabled(controls.canOpenPaytable);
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
