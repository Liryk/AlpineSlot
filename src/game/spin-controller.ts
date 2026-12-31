import type { SpinApi } from './api/spin-api';
import type { SpinResult } from './api/spin-result';

const betLevels = [25, 50, 100, 200, 500];
const initialBet = 100;

export interface SpinControls {
  readonly balance: number;
  readonly bet: number;
  readonly canDecreaseBet: boolean;
  readonly canIncreaseBet: boolean;
  readonly buttonState: 'ready' | 'spinning' | 'insufficient-balance';
}

interface SpinView {
  updateControls(controls: SpinControls): void;
  startSpin(): void;
  present(result: SpinResult): Promise<void>;
}

export class SpinController {
  private betIndex = betLevels.indexOf(initialBet);
  private isSpinning = false;

  constructor(
    private readonly api: SpinApi,
    private readonly view: SpinView,
    private balance: number,
  ) {}

  get controls(): SpinControls {
    const bet = betLevels[this.betIndex];

    return {
      balance: this.balance,
      bet,
      canDecreaseBet: !this.isSpinning && this.betIndex > 0,
      canIncreaseBet: !this.isSpinning && this.betIndex < betLevels.length - 1,
      buttonState: this.isSpinning
        ? 'spinning'
        : this.balance < bet
          ? 'insufficient-balance'
          : 'ready',
    };
  }

  changeBet(direction: -1 | 1): void {
    const nextIndex = this.betIndex + direction;

    if (this.isSpinning || nextIndex < 0 || nextIndex >= betLevels.length) {
      return;
    }

    this.betIndex = nextIndex;
    this.view.updateControls(this.controls);
  }

  async spin(): Promise<void> {
    const { bet, buttonState } = this.controls;

    if (buttonState !== 'ready') {
      return;
    }

    this.isSpinning = true;

    try {
      this.view.updateControls(this.controls);
      this.view.startSpin();
      const result = await this.api.spin({
        requestId: crypto.randomUUID(),
        bet,
      });

      this.balance = result.balance;
      await this.view.present(result);
    } finally {
      this.isSpinning = false;
      this.view.updateControls(this.controls);
    }
  }
}
