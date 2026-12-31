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
  readonly win: number;
  readonly canDecreaseBet: boolean;
  readonly canIncreaseBet: boolean;
  readonly buttonState:
    | 'ready'
    | 'quick-stop'
    | 'stopping'
    | 'retry'
    | 'insufficient-balance';
}

interface SpinView<TSymbol> {
  updateControls(controls: SpinControls): void;
  startSpin(): void;
  prepareStop(result: SpinResult): SpinPlan<TSymbol>;
  stopSpin(plan: SpinPlan<TSymbol>): Promise<void>;
  accelerateStop(): void;
  cancelRolling(): void;
}

export class SpinController<TSymbol> {
  private betIndex = betLevels.indexOf(initialBet);
  private win = 0;
  private state: SpinState = { phase: 'Idle' };
  private quickStopRequested = false;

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
        return this.quickStopRequested ? 'stopping' : 'quick-stop';
      case 'PresentationFailed':
        return 'retry';
    }
  }

  private transitionTo(state: SpinState): void {
    if (state.phase === 'Idle') {
      this.quickStopRequested = false;
    }

    this.state = state;
    this.view.updateControls(this.controls);
  }

  get controls(): SpinControls {
    const bet = betLevels[this.betIndex];

    return {
      balance: this.balance,
      bet,
      win: this.win,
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

    if (buttonState === 'quick-stop') {
      this.quickStopRequested = true;
      this.view.updateControls(this.controls);
      if (this.state.phase === 'Stopping') {
        this.view.accelerateStop();
      }
      return;
    }

    if (buttonState !== 'ready' && buttonState !== 'retry') {
      return;
    }

    let result =
      this.state.phase === 'PresentationFailed' ? this.state.result : null;
    this.win = 0;
    this.transitionTo({ phase: 'Spinning' });

    try {
      this.view.startSpin();
      result ??= await this.api.spin({ requestId: crypto.randomUUID(), bet });
      const plan = this.view.prepareStop(result);
      const queuedQuickStop = this.quickStopRequested;
      this.transitionTo({ phase: 'Stopping' });
      const stopped = this.view.stopSpin(plan);
      if (queuedQuickStop) {
        this.view.accelerateStop();
      }
      await stopped;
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
    this.win = result.win;
    this.transitionTo({ phase: 'Idle' });
  }
}
