import type { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import { GameMode } from '../api/spin-result';
import { SpinButtonState, type SpinControls } from '../spin-controller';
import { Button, uiText } from '../ui/controls';
import { createWinCounter, creditsFormat } from '../ui/win-counter';

const width = 744;
const height = 76;

const spinLabel = 'Spin';
const presentingLabels = {
  [GameMode.Base]: spinLabel,
  [GameMode.FreeSpins]: 'Free Spin',
};

const spinLabels = {
  [SpinButtonState.Ready]: spinLabel,
  [SpinButtonState.QuickStop]: 'Quick Stop',
  [SpinButtonState.Stopping]: 'Stopping…',
  [SpinButtonState.Retry]: 'Try again',
  [SpinButtonState.InsufficientBalance]: 'Low balance',
};

export class SlotHud extends Container {
  private readonly paytable = new Button('Paytable', 'Paytable', 108, {
    fontSize: 20,
  });
  private readonly balance = uiText('', 24, 0xffffff, true);
  private readonly bet = uiText('', 24, 0xffffff, true);
  private readonly win = uiText('0', 24, 0xffe2a6, true);
  private winTarget = 0;
  private winCounter?: gsap.core.Timeline;
  private readonly decreaseBet = new Button('−', 'Decrease bet', 56);
  private readonly increaseBet = new Button('+', 'Increase bet', 56);
  private readonly spin = new Button(spinLabel, spinLabel, 168, {
    accent: true,
  });

  constructor() {
    super();
    this.once('destroyed', () => {
      this.winCounter?.kill();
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

  setWinCounterPaused(paused: boolean): void {
    this.winCounter?.paused(paused);
  }

  private updateWin(amount: number): void {
    if (amount === this.winTarget) return;

    this.winCounter?.kill();
    this.winTarget = amount;
    if (amount === 0) {
      this.winCounter = undefined;
      this.win.text = '0';
      return;
    }

    this.winCounter = createWinCounter(this.win, amount, 0.5);
    this.winCounter.eventCallback('onComplete', () => {
      this.winCounter = undefined;
    });
    this.winCounter.play();
  }

  updateControls(controls: SpinControls): void {
    this.balance.text = creditsFormat.format(controls.balance);
    this.bet.text = creditsFormat.format(controls.bet);
    this.updateWin(controls.win);
    this.paytable.setEnabled(controls.canOpenPaytable);
    this.decreaseBet.setEnabled(controls.canDecreaseBet);
    this.increaseBet.setEnabled(controls.canIncreaseBet);
    const label =
      controls.buttonState === SpinButtonState.Presenting
        ? presentingLabels[controls.mode]
        : spinLabels[controls.buttonState];
    this.spin.setLabel(label);
    this.spin.setEnabled(controls.canPressSpin);
  }
}
