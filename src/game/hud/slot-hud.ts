import type { gsap } from 'gsap';
import {
  Container,
  NineSliceSprite,
  Sprite,
  type Text,
  type Texture,
} from 'pixi.js';
import type { AutoSpinCount, SpinControls } from '../spin-controller';
import { Button, uiText } from '../ui/controls';
import { createWinCounter, creditsFormat } from '../ui/win-counter';
import { AutoSpinMenu } from './auto-spin-menu';
import { SpinButton } from './spin-button';

const maxControlsWidth = 960;
const panelInset = 60;
const maxHeightShare = 0.2;
const betX = 106;
const freeSpinsBetX = 60;

export interface HudTextures {
  panel: Texture;
  infoButton: Texture;
  betButton: Texture;
  betDisplay: Texture;
  winDisplay: Texture;
  spinButton: Texture;
}

function betDisplay(texture: Texture, label: string, value: Text): Container {
  const field = new Container();
  const face = new Sprite({ texture, width: 92, height: 60 });
  const caption = uiText(label, 10, 0xc3d4e5, true);
  caption.position.set(50, 22);
  value.position.set(50, 38);
  field.addChild(face, caption, value);
  return field;
}

export class SlotHud extends Container {
  private readonly panel: NineSliceSprite;
  private readonly betControls = new Container();
  private readonly spinControls = new Container();
  private readonly paytable: Button;
  private readonly balance = uiText('', 13, 0xc3d4e5, true);
  readonly balanceField = new Container();
  private readonly bet = uiText('', 18, 0xffffff, true);
  private readonly betField: Container;
  private readonly totalWin = uiText('', 16, 0xffe2a6, true);
  private readonly totalWinField: Container;
  private readonly win = uiText('0', 21, 0xffe2a6, true);
  private winTarget?: number;
  private winCounter?: gsap.core.Timeline;
  private readonly decreaseBet: Button;
  private readonly increaseBet: Button;
  private readonly spin: SpinButton;
  private readonly autoSpinMenu = new AutoSpinMenu();

  constructor(textures: HudTextures) {
    super();
    this.once('destroyed', () => {
      this.winCounter?.kill();
    });

    this.panel = new NineSliceSprite(textures.panel);
    this.panel.anchor.set(0.5, 0);
    this.panel.eventMode = 'none';

    this.paytable = new Button('', 'Paytable', 50, {
      texture: textures.infoButton,
    });
    const betButtonOptions = { texture: textures.betButton };
    this.decreaseBet = new Button('−', 'Decrease bet', 42, betButtonOptions);
    this.increaseBet = new Button('+', 'Increase bet', 42, betButtonOptions);
    this.betField = betDisplay(textures.betDisplay, 'TOTAL BET', this.bet);
    this.totalWinField = betDisplay(
      textures.betDisplay,
      'TOTAL WIN',
      this.totalWin,
    );
    this.totalWinField.visible = false;
    this.spin = new SpinButton(textures.spinButton);

    const winDisplay = new Sprite({
      texture: textures.winDisplay,
      anchor: { x: 0.5, y: 0 },
      width: 232,
      height: 68,
    });
    const winCaption = uiText('WIN', 10, 0xc3d4e5, true);
    winDisplay.y = 4;
    winCaption.y = 22;
    this.win.y = 37;
    this.balanceField.y = 53;
    this.balanceField.addChild(this.balance);

    this.paytable.position.set(0, 8);
    this.decreaseBet.position.set(60, 8);
    this.betField.position.set(betX, 8);
    this.increaseBet.position.set(202, 8);
    this.totalWinField.position.set(157, 8);
    this.betControls.addChild(
      this.paytable,
      this.decreaseBet,
      this.betField,
      this.increaseBet,
      this.totalWinField,
    );

    this.spin.position.set(-this.spin.width, 8);
    this.autoSpinMenu.position.set(-this.spin.width / 2, this.spin.y - 10);
    this.spinControls.addChild(this.spin, this.autoSpinMenu);

    this.addChild(
      this.panel,
      this.betControls,
      winDisplay,
      winCaption,
      this.win,
      this.balanceField,
      this.spinControls,
    );
  }

  fit(width: number, height: number, sceneScale: number): void {
    const scale = Math.min(
      Math.max(1, sceneScale),
      width / this.panel.texture.width,
      (height * maxHeightShare) / this.panel.height,
    );
    this.scale.set(scale);
    this.panel.width = width / scale;
    this.position.set(width / 2, height - this.panel.height * scale);

    const controlsWidth = Math.min(
      maxControlsWidth,
      this.panel.width - panelInset * 2,
    );
    this.betControls.x = -controlsWidth / 2;
    this.spinControls.x = controlsWidth / 2;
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
    this.balance.text = `BALANCE  ${creditsFormat.format(controls.balance)}`;
    this.bet.text = creditsFormat.format(controls.bet);
    this.updateFreeSpins(controls.freeSpins);
    this.updateWin(controls.win);
    this.paytable.setEnabled(controls.canOpenPaytable);
    this.decreaseBet.setEnabled(controls.canDecreaseBet);
    this.increaseBet.setEnabled(controls.canIncreaseBet);
    this.spin.update(controls);
  }
}
