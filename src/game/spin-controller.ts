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
  private pendingResult: SpinResult | null = null;

  constructor(
    private readonly api: SpinApi,
    private readonly view: SpinView,
    private balance: number,
  ) {}

  private get canChangeBet(): boolean {
    return !this.isSpinning && !this.pendingResult;
  }

  get controls(): SpinControls {
    const bet = betLevels[this.betIndex];

    return {
      balance: this.balance,
      bet,
      canDecreaseBet: this.canChangeBet && this.betIndex > 0,
      canIncreaseBet: this.canChangeBet && this.betIndex < betLevels.length - 1,
      buttonState: this.isSpinning
        ? 'spinning'
        : !this.pendingResult && this.balance < bet
          ? 'insufficient-balance'
          : 'ready',
    };
  }

  changeBet(direction: -1 | 1): void {
    const nextIndex = this.betIndex + direction;

    if (!this.canChangeBet || nextIndex < 0 || nextIndex >= betLevels.length) {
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

      if (!this.pendingResult) {
        this.pendingResult = await this.api.spin({
          requestId: crypto.randomUUID(),
          bet,
        });
        this.balance = this.pendingResult.balance;
      }

      await this.view.present(this.pendingResult);
      this.pendingResult = null;
    } finally {
      this.isSpinning = false;
      this.view.updateControls(this.controls);
    }
  }
}
