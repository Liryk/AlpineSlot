import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SpinApi } from './api/spin-api';
import { GameMode, type SpinResult } from './api/spin-result';
import { betLevels, initialBet } from './bet';

export const autoSpinCounts = [10, 25, 50, 100] as const;
export type AutoSpinCount = (typeof autoSpinCounts)[number];
export type SpinFailure = 'request' | 'stop' | 'presentation';

export enum SpinButtonState {
  Ready = 'ready',
  AutoSpin = 'auto-spin',
  QuickStop = 'quick-stop',
  Stopping = 'stopping',
  Presenting = 'presenting',
  Retry = 'retry',
  InsufficientBalance = 'insufficient-balance',
}

type SpinState =
  | { phase: 'Idle' }
  | { phase: 'Spinning' }
  | { phase: 'Stopping' }
  | { phase: 'PresentResult' }
  | { phase: 'RequestFailed'; requestId: string }
  | { phase: 'PresentationFailed'; result: SpinResult; reelsStopped: boolean };

export interface SpinControls {
  readonly mode: GameMode;
  readonly freeSpins: SpinResult['freeSpins'];
  readonly autoSpinsRemaining: number;
  readonly balance: number;
  readonly bet: number;
  readonly win: number;
  readonly canOpenPaytable: boolean;
  readonly canDecreaseBet: boolean;
  readonly canIncreaseBet: boolean;
  readonly buttonState: SpinButtonState;
  readonly canPressSpin: boolean;
}

interface SpinView<TSymbol> {
  updateControls(controls: SpinControls): void;
  startSpin(): void;
  prepareStop(result: SpinResult): SpinPlan<TSymbol>;
  stopSpin(
    plan: SpinPlan<TSymbol>,
    mode: 'animated' | 'instant',
  ): Promise<void>;
  accelerateStop(): void;
  cancelRolling(): void;
  presentResult(result: SpinResult, autoSpin: boolean): Promise<void>;
  showError?(failure: SpinFailure, error: unknown): Promise<void>;
}

export class SpinController<TSymbol> {
  private betIndex = betLevels.indexOf(initialBet);
  private win = 0;
  private freeSpins: SpinResult['freeSpins'] = null;
  private autoSpinsRemaining = 0;
  private state: SpinState = { phase: 'Idle' };
  private quickStopRequested = false;

  constructor(
    private readonly api: SpinApi,
    private readonly view: SpinView<TSymbol>,
    private balance: number,
  ) {}

  private get mode(): GameMode {
    return this.freeSpins ? GameMode.FreeSpins : GameMode.Base;
  }

  private get canChangeBet(): boolean {
    return this.mode === GameMode.Base && this.state.phase === 'Idle';
  }

  private getButtonState(bet: number): SpinButtonState {
    switch (this.state.phase) {
      case 'Idle':
        if (this.mode === GameMode.Base && this.balance < bet) {
          return SpinButtonState.InsufficientBalance;
        }
        return SpinButtonState.Ready;
      case 'Spinning':
      case 'Stopping':
        if (this.quickStopRequested) return SpinButtonState.Stopping;
        return this.autoSpinsRemaining > 0
          ? SpinButtonState.AutoSpin
          : SpinButtonState.QuickStop;
      case 'PresentResult':
        return this.autoSpinsRemaining > 0
          ? SpinButtonState.AutoSpin
          : SpinButtonState.Presenting;
      case 'RequestFailed':
      case 'PresentationFailed':
        return SpinButtonState.Retry;
    }
  }

  private transitionTo(state: SpinState): void {
    this.state = state;
    this.view.updateControls(this.controls);
  }

  get controls(): SpinControls {
    const bet = betLevels[this.betIndex];
    const buttonState = this.getButtonState(bet);

    return {
      mode: this.mode,
      freeSpins: this.freeSpins,
      autoSpinsRemaining: this.autoSpinsRemaining,
      balance: this.balance,
      bet,
      win: this.win,
      canOpenPaytable: this.state.phase === 'Idle',
      canDecreaseBet: this.canChangeBet && this.betIndex > 0,
      canIncreaseBet: this.canChangeBet && this.betIndex < betLevels.length - 1,
      buttonState,
      canPressSpin:
        buttonState === SpinButtonState.Ready ||
        buttonState === SpinButtonState.AutoSpin ||
        buttonState === SpinButtonState.QuickStop ||
        (buttonState === SpinButtonState.Retry && !this.view.showError),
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

  async spin(count?: AutoSpinCount): Promise<void> {
    const { bet, buttonState, canPressSpin } = this.controls;
    if (!canPressSpin) return;

    if (count !== undefined) {
      if (buttonState !== SpinButtonState.Ready) return;
      this.autoSpinsRemaining = count;
    } else if (
      buttonState === SpinButtonState.QuickStop ||
      buttonState === SpinButtonState.AutoSpin
    ) {
      this.autoSpinsRemaining = 0;
      this.quickStopRequested = this.state.phase !== 'PresentResult';
      this.view.updateControls(this.controls);
      if (this.state.phase === 'Stopping') {
        this.view.accelerateStop();
      }
      return;
    }

    do {
      const paid = this.mode === GameMode.Base;
      await this.playRound(bet);
      if (paid && this.autoSpinsRemaining > 0) {
        this.autoSpinsRemaining--;
      }
    } while (
      this.mode === GameMode.FreeSpins ||
      (this.autoSpinsRemaining > 0 && this.balance >= bet)
    );

    this.autoSpinsRemaining = 0;
    this.transitionTo({ phase: 'Idle' });
  }

  private async playRound(bet: number): Promise<void> {
    const retry = this.state.phase === 'PresentationFailed' ? this.state : null;
    let result = retry?.result;
    const requestId =
      this.state.phase === 'RequestFailed'
        ? this.state.requestId
        : (result?.requestId ?? crypto.randomUUID());

    let reelsStopped = retry?.reelsStopped ?? false;
    for (;;) {
      try {
        if (!result) {
          this.win = 0;
          this.transitionTo({ phase: 'Spinning' });
          this.view.startSpin();
          result = await this.api.spin({ requestId, bet });
          await this.stopReels(result);
        } else if (!reelsStopped) {
          await this.view.stopSpin(this.view.prepareStop(result), 'instant');
        }
        reelsStopped = true;

        this.balance = result.balance;
        this.win = result.win;
        if (result.mode === GameMode.FreeSpins) {
          this.freeSpins = result.freeSpins;
        }
        this.transitionTo({ phase: 'PresentResult' });
        await this.view.presentResult(result, this.autoSpinsRemaining > 0);
        break;
      } catch (error) {
        this.autoSpinsRemaining = 0;
        if (!reelsStopped) this.view.cancelRolling();
        let failure: SpinFailure;
        if (result) {
          this.balance = result.balance;
          this.transitionTo({
            phase: 'PresentationFailed',
            result,
            reelsStopped,
          });
          failure = reelsStopped ? 'presentation' : 'stop';
        } else {
          this.transitionTo({ phase: 'RequestFailed', requestId });
          failure = 'request';
        }
        if (!this.view.showError) throw error;
        await this.view.showError(failure, error);
      }
    }

    this.quickStopRequested = false;
    const bonus = result.freeSpins;
    if (bonus?.event === 'TRIGGER') {
      this.freeSpins = bonus;
    } else if (bonus?.event === 'FINISH') {
      this.freeSpins = null;
    }
  }

  private async stopReels(result: SpinResult): Promise<void> {
    const plan = this.view.prepareStop(result);
    const queuedQuickStop = this.quickStopRequested;
    this.transitionTo({ phase: 'Stopping' });
    const stopped = this.view.stopSpin(plan, 'animated');
    if (queuedQuickStop) {
      this.view.accelerateStop();
    }
    await stopped;
  }
}
