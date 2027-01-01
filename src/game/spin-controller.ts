import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SessionStorage } from './api/session-storage';
import type { SpinApi, SpinRequest } from './api/spin-api';
import { GameMode, type SpinResult } from './api/spin-result';
import { betLevels, initialBet } from './bet';
import type { ClientSession } from './client-session';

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

interface Round {
  readonly request: SpinRequest;
  result?: SpinResult;
  reelsStopped?: boolean;
  presentation?: 'shown' | 'saved';
}

type SpinState =
  | { phase: 'Idle' }
  | { phase: 'Restoring' }
  | { phase: 'Spinning'; request: SpinRequest }
  | { phase: 'Stopping' }
  | { phase: 'PresentResult'; round: Round }
  | { phase: 'ShowingError' }
  | { phase: 'Failed'; round: Round };

export interface SpinControls {
  readonly isRestoring: boolean;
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
  private lastResult: SpinResult | null = null;

  constructor(
    private readonly api: SpinApi,
    private readonly view: SpinView<TSymbol>,
    private balance: number,
    private readonly storage?: SessionStorage<ClientSession>,
  ) {}

  async restore(): Promise<void> {
    if (this.state.phase !== 'Idle') return;
    const saved = this.storage?.load();
    if (!saved) {
      this.view.updateControls(this.controls);
      return;
    }

    if (saved.phase === 'Presenting') {
      const { requestId, bet } = saved.result;
      this.betIndex = betLevels.indexOf(bet);
      this.transitionTo({ phase: 'Restoring' });
      await this.playSeries({
        request: { requestId, bet },
        result: saved.result,
      });
      return;
    }

    const bet = saved.phase === 'Idle' ? saved.bet : saved.request.bet;
    this.betIndex = betLevels.indexOf(bet);
    if (saved.lastResult) this.applyCompletedResult(saved.lastResult);
    if (saved.phase === 'Pending') this.win = 0;
    this.transitionTo({ phase: 'Restoring' });
    if (saved.lastResult) await this.showReels(saved.lastResult);

    if (saved.phase === 'Pending') {
      this.quickStopRequested = saved.quickStopRequested;
      await this.playSeries({ request: saved.request });
    } else if (this.freeSpins) {
      await this.playSeries();
    } else {
      this.transitionTo({ phase: 'Idle' });
    }
  }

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
      case 'Restoring':
        return SpinButtonState.Presenting;
      case 'PresentResult':
        return this.autoSpinsRemaining > 0
          ? SpinButtonState.AutoSpin
          : SpinButtonState.Presenting;
      case 'ShowingError':
      case 'Failed':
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
      isRestoring: this.state.phase === 'Restoring',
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
        this.state.phase === 'Failed',
    };
  }

  changeBet(direction: -1 | 1): void {
    const nextIndex = this.betIndex + direction;

    if (!this.canChangeBet || nextIndex < 0 || nextIndex >= betLevels.length) {
      return;
    }

    this.saveIdle(betLevels[nextIndex], this.lastResult);
    this.betIndex = nextIndex;
    this.transitionTo({ phase: 'Idle' });
  }

  async spin(count?: AutoSpinCount): Promise<void> {
    const { buttonState, canPressSpin } = this.controls;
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
      if (this.state.phase === 'Spinning') {
        this.savePending(this.state.request);
      }
      this.view.updateControls(this.controls);
      if (this.state.phase === 'Stopping') {
        this.view.accelerateStop();
      }
      return;
    }

    const retry = this.state.phase === 'Failed' ? this.state.round : undefined;
    // A settled retry skips Spinning, so lock input before replaying the result.
    if (retry?.result) this.transitionTo({ phase: 'Restoring' });
    await this.playSeries(retry);
  }

  private async playSeries(resume?: Round): Promise<void> {
    const bet = betLevels[this.betIndex];
    do {
      const paid = this.mode === GameMode.Base;
      const round = resume ?? {
        request: { requestId: crypto.randomUUID(), bet },
      };
      const restoring = !!resume && this.state.phase === 'Restoring';
      const outcome = await this.playRound(round, restoring);
      if (outcome === 'awaitingRetry') return;
      resume = undefined;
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

  private savePending(request: SpinRequest): void {
    this.storage?.save({
      phase: 'Pending',
      request,
      quickStopRequested: this.quickStopRequested,
      lastResult: this.lastResult,
    });
  }

  private saveIdle(bet: number, lastResult: SpinResult | null): void {
    this.storage?.save({ phase: 'Idle', bet, lastResult });
  }

  confirmSummary(): void {
    if (this.state.phase !== 'PresentResult') return;
    const { round } = this.state;
    if (round.result?.freeSpins?.event === 'FINISH') {
      this.completeRound(round, round.result);
    }
  }

  private completeRound(round: Round, result: SpinResult): void {
    if (round.presentation === 'saved') return;
    round.presentation = 'shown';
    this.saveIdle(result.bet, result);
    round.presentation = 'saved';
    this.applyCompletedResult(result);
    this.quickStopRequested = false;
  }

  private applyCompletedResult(result: SpinResult): void {
    this.balance = result.balance;
    this.win = result.win;
    this.freeSpins =
      result.freeSpins?.event === 'FINISH' ? null : result.freeSpins;
    this.lastResult = result;
  }

  private async resolveRound(
    round: Round,
    restoring: boolean,
  ): Promise<SpinResult> {
    const animate = !restoring && !round.result;
    if (!round.result) {
      this.win = 0;
      this.savePending(round.request);
      if (animate) {
        this.transitionTo({ phase: 'Spinning', request: round.request });
        this.view.startSpin();
      }
      round.result = await this.api.spin(round.request);
    }

    const { result } = round;
    if (!round.reelsStopped) {
      this.storage?.save({ phase: 'Presenting', result });
      if (animate) await this.stopReels(result);
      else await this.showReels(result);
      round.reelsStopped = true;
    }
    return result;
  }

  private async playRound(
    round: Round,
    restoring: boolean,
  ): Promise<'completed' | 'awaitingRetry'> {
    for (;;) {
      try {
        const result = await this.resolveRound(round, restoring);
        if (!round.presentation) {
          this.balance = result.balance;
          this.win = result.win;
          if (result.mode === GameMode.FreeSpins) {
            this.freeSpins = result.freeSpins;
          }
          this.transitionTo({ phase: 'PresentResult', round });
          await this.view.presentResult(result, this.autoSpinsRemaining > 0);
        }
        this.completeRound(round, result);
        return 'completed';
      } catch (error) {
        this.autoSpinsRemaining = 0;
        if (!round.reelsStopped) this.view.cancelRolling();
        if (round.result) this.balance = round.result.balance;
        if (!this.view.showError) {
          this.transitionTo({ phase: 'Failed', round });
          throw error;
        }
        this.transitionTo({ phase: 'ShowingError' });
        const failure = !round.result
          ? 'request'
          : round.reelsStopped
            ? 'presentation'
            : 'stop';
        try {
          await this.view.showError(failure, error);
        } catch (popupError) {
          console.warn('Spin error popup failed.', popupError);
          this.transitionTo({ phase: 'Failed', round });
          return 'awaitingRetry';
        }
      }
    }
  }

  private showReels(result: SpinResult): Promise<void> {
    return this.view.stopSpin(this.view.prepareStop(result), 'instant');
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
