import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SpinApi } from './api/spin-api';
import type { SpinResult } from './api/spin-result';

const betLevels = [25, 50, 100, 200, 500];
const initialBet = 100;

type SpinState =
  | { phase: 'Idle'; requestFailed?: boolean }
  | { phase: 'Spinning' }
  | { phase: 'Stopping' }
  | { phase: 'PresentResult' }
  | { phase: 'PresentationFailed'; result: SpinResult; reelsStopped: boolean };

export interface SpinControls {
  readonly balance: number;
  readonly bet: number;
  readonly win: number;
  readonly canOpenPaytable: boolean;
  readonly canDecreaseBet: boolean;
  readonly canIncreaseBet: boolean;
  readonly buttonState:
    | 'ready'
    | 'quick-stop'
    | 'stopping'
    | 'presenting'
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
  presentResult(result: SpinResult): void | Promise<void>;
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
      case 'PresentResult':
        return 'presenting';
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
      canOpenPaytable: this.state.phase === 'Idle',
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

    const retry = this.state.phase === 'PresentationFailed' ? this.state : null;
    let result = retry?.result;

    try {
      if (!result || !retry?.reelsStopped) {
        this.win = 0;
        this.transitionTo({ phase: 'Spinning' });
        this.view.startSpin();
        result ??= await this.api.spin({ requestId: crypto.randomUUID(), bet });
        await this.stopReels(result);
      }

      this.balance = result.balance;
      this.win = result.win;
      this.transitionTo({ phase: 'PresentResult' });
      await this.view.presentResult(result);
    } catch (error) {
      const reelsStopped = this.state.phase === 'PresentResult';
      if (!reelsStopped) {
        this.view.cancelRolling();
      }
      if (result) {
        this.balance = result.balance;
        this.transitionTo({
          phase: 'PresentationFailed',
          result,
          reelsStopped,
        });
      } else {
        this.transitionTo({ phase: 'Idle', requestFailed: true });
      }
      throw error;
    }

    this.transitionTo({ phase: 'Idle' });
  }

  private async stopReels(result: SpinResult): Promise<void> {
    const plan = this.view.prepareStop(result);
    const queuedQuickStop = this.quickStopRequested;
    this.transitionTo({ phase: 'Stopping' });
    const stopped = this.view.stopSpin(plan);
    if (queuedQuickStop) {
      this.view.accelerateStop();
    }
    await stopped;
  }
}
