import type { gsap } from 'gsap';
import { Container, NineSliceSprite, type Text, type Texture } from 'pixi.js';
import type { AutoSpinCount, SpinControls } from '../spin-controller';
import { Button, uiText } from '../ui/controls';
import { createWinCounter, creditsFormat } from '../ui/win-counter';
import { AutoSpinMenu } from './auto-spin-menu';
import { SpinButton } from './spin-button';

const controlsWidth = 744;
const betX = 340;
const freeSpinsBetX = 286;

function hudField(label: string, value: Text, x: number): Container {
  const field = new Container();
  const caption = uiText(label, 16, 0xb8c2d6);
  field.x = x;
  caption.y = 23;
  value.y = 50;
  field.addChild(caption, value);
  return field;
}

export class SlotHud extends Container {
  private readonly panel: NineSliceSprite;
  private readonly paytable = new Button('Paytable', 'Paytable', 108, {
    fontSize: 20,
  });
  private readonly balance = uiText('', 24, 0xffffff, true);
  readonly balanceField = hudField('Balance', this.balance, 182);
  private readonly bet = uiText('', 24, 0xffffff, true);
  private readonly betField = hudField('Bet', this.bet, betX);
  private readonly totalWin = uiText('', 24, 0xffe2a6, true);
  private readonly totalWinField = hudField('Total Win', this.totalWin, 390);
  private readonly win = uiText('0', 24, 0xffe2a6, true);
  private winTarget?: number;
  private winCounter?: gsap.core.Timeline;
  private readonly decreaseBet = new Button('−', 'Decrease bet', 56);
  private readonly increaseBet = new Button('+', 'Increase bet', 56);
  private readonly spin = new SpinButton();
  private readonly autoSpinMenu = new AutoSpinMenu();

  constructor(panelTexture: Texture) {
    super();
    this.once('destroyed', () => {
      this.winCounter?.kill();
    });

    this.panel = new NineSliceSprite(panelTexture);
    this.panel.eventMode = 'none';
    this.totalWinField.visible = false;

    this.paytable.position.set(12, 8);
    this.decreaseBet.position.set(244, 8);
    this.increaseBet.position.set(380, 8);
    this.spin.position.set(564, 8);
    this.autoSpinMenu.position.set(
      this.spin.x + this.spin.width / 2,
      this.spin.y - 10,
    );

    this.addChild(
      this.panel,
      this.paytable,
      this.balanceField,
      this.betField,
      this.decreaseBet,
      this.increaseBet,
      this.totalWinField,
      hudField('Win', this.win, 500),
      this.spin,
      this.autoSpinMenu,
    );
  }

  fit(width: number, height: number, sceneScale: number): void {
    const scale = Math.min(sceneScale, width / this.panel.texture.width);
    this.scale.set(scale);
    this.panel.width = width / scale;
    this.panel.x = (controlsWidth - this.panel.width) / 2;
    this.position.set(
      (width - controlsWidth * scale) / 2,
      height - this.panel.height * scale,
    );
  }

  bindControls(
    onSpin: (count?: AutoSpinCount) => void,
    onBetChange: (direction: -1 | 1) => void,
    onPaytable: () => void,
  ): void {
    this.paytable.on('pointertap', onPaytable);
    this.decreaseBet.on('pointertap', () => onBetChange(-1));
    this.increaseBet.on('pointertap', () => onBetChange(1));
    this.autoSpinMenu.onSelect = onSpin;
    this.spin.bind(
      () => {
        if (this.autoSpinMenu.visible) this.closeAutoSpinMenu();
        else onSpin();
      },
      () => {
        this.autoSpinMenu.visible = true;
      },
    );
  }

  closeAutoSpinMenu(): void {
    this.autoSpinMenu.visible = false;
  }

  setWinCounterPaused(paused: boolean): void {
    this.winCounter?.paused(paused);
  }

  private updateWin(amount: number): void {
    if (amount === this.winTarget) return;

    const initial = this.winTarget === undefined;
    this.winCounter?.kill();
    this.winTarget = amount;
    if (initial || amount === 0) {
      this.winCounter = undefined;
      this.win.text = creditsFormat.format(amount);
      return;
    }

    this.winCounter = createWinCounter(this.win, amount, 0.5);
    this.winCounter.eventCallback('onComplete', () => {
      this.winCounter = undefined;
    });
    this.winCounter.play();
  }

  private updateFreeSpins(freeSpins: SpinControls['freeSpins']): void {
    this.totalWinField.visible = freeSpins !== null;
    this.decreaseBet.visible = !freeSpins;
    this.increaseBet.visible = !freeSpins;
    this.betField.x = freeSpins ? freeSpinsBetX : betX;

    if (freeSpins) {
      this.totalWin.text = creditsFormat.format(freeSpins.totalWin);
    }
  }

  updateControls(controls: SpinControls): void {
    this.closeAutoSpinMenu();
    this.balance.text = creditsFormat.format(controls.balance);
    this.bet.text = creditsFormat.format(controls.bet);
    this.updateFreeSpins(controls.freeSpins);
    this.updateWin(controls.win);
    this.paytable.setEnabled(controls.canOpenPaytable);
    this.decreaseBet.setEnabled(controls.canDecreaseBet);
    this.increaseBet.setEnabled(controls.canIncreaseBet);
    this.spin.update(controls);
  }
}
