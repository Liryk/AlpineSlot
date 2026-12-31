import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SpinApi } from './api/spin-api';
import type { SpinResult } from './api/spin-result';

const betLevels = [25, 50, 100, 200, 500];
const initialBet = 100;

type SpinState =
  | { phase: 'Idle'; requestFailed?: boolean }
  | { phase: 'Spinning' }
  | { phase: 'Stopping' }
  | { phase: 'PresentationFailed'; result: SpinResult };

export interface SpinControls {
  readonly balance: number;
  readonly bet: number;
  readonly canDecreaseBet: boolean;
  readonly canIncreaseBet: boolean;
  readonly buttonState: 'ready' | 'spinning' | 'retry' | 'insufficient-balance';
}

interface SpinView<TSymbol> {
  updateControls(controls: SpinControls): void;
  startSpin(): void;
  prepareStop(result: SpinResult): Promise<SpinPlan<TSymbol>>;
  stopSpin(plan: SpinPlan<TSymbol>): Promise<void>;
  cancelRolling(): void;
}

export class SpinController<TSymbol> {
  private betIndex = betLevels.indexOf(initialBet);
  private state: SpinState = { phase: 'Idle' };

  constructor(
    private readonly api: SpinApi,
    private readonly view: SpinView<TSymbol>,
    private balance: number,
  ) {}

  private get canChangeBet(): boolean {
    return this.state.phase === 'Idle';
  }

  private getButtonState(bet: number): SpinControls['buttonState'] {
    switch (this.state.phase) {
      case 'Idle':
        if (this.balance < bet) {
          return 'insufficient-balance';
        }
        return this.state.requestFailed ? 'retry' : 'ready';
      case 'Spinning':
      case 'Stopping':
        return 'spinning';
      case 'PresentationFailed':
        return 'retry';
    }
  }

  private transitionTo(state: SpinState): void {
    this.state = state;
    this.view.updateControls(this.controls);
  }

  get controls(): SpinControls {
    const bet = betLevels[this.betIndex];

    return {
      balance: this.balance,
      bet,
      canDecreaseBet: this.canChangeBet && this.betIndex > 0,
      canIncreaseBet: this.canChangeBet && this.betIndex < betLevels.length - 1,
      buttonState: this.getButtonState(bet),
    };
  }

  changeBet(direction: -1 | 1): void {
    const nextIndex = this.betIndex + direction;

    if (!this.canChangeBet || nextIndex < 0 || nextIndex >= betLevels.length) {
      return;
    }

    this.betIndex = nextIndex;
    this.transitionTo({ phase: 'Idle' });
  }

  async spin(): Promise<void> {
    const { bet, buttonState } = this.controls;

    if (buttonState !== 'ready' && buttonState !== 'retry') {
      return;
    }

    let result =
      this.state.phase === 'PresentationFailed' ? this.state.result : null;
    this.transitionTo({ phase: 'Spinning' });

    try {
      this.view.startSpin();
      result ??= await this.api.spin({ requestId: crypto.randomUUID(), bet });
      const plan = await this.view.prepareStop(result);
      this.transitionTo({ phase: 'Stopping' });
      await this.view.stopSpin(plan);
    } catch (error) {
      this.view.cancelRolling();
      if (result) {
        this.balance = result.balance;
        this.transitionTo({ phase: 'PresentationFailed', result });
      } else {
        this.transitionTo({ phase: 'Idle', requestFailed: true });
      }
      throw error;
    }

    this.balance = result.balance;
    this.transitionTo({ phase: 'Idle' });
  }
}
