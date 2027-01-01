import type { SpinRequest } from '../../game/api/spin-api';
import { GameMode, type SpinResult } from '../../game/api/spin-result';
import type { MockSessionState } from './mock-session-snapshot';
import { baseSpins, freeSpins } from './spin-scenario';

const fixtureBet = 100;
const awardsByScatterCount = [0, 0, 0, 5, 8, 12];

export class MockSpinSession {
  private current: MockSessionState;

  constructor(initial: number | MockSessionState) {
    this.current =
      typeof initial === 'number'
        ? { balance: initial, nextBaseIndex: 0, bonus: null }
        : initial;
  }

  get state(): MockSessionState {
    return this.current;
  }

  settle(request: SpinRequest): SpinResult {
    const { balance, bonus, nextBaseIndex } = this.current;
    const outcome = bonus
      ? freeSpins[bonus.nextIndex]
      : baseSpins[nextBaseIndex];
    if (!outcome) throw new Error('Missing spin in the demo scenario.');

    const bet = bonus?.bet ?? request.bet;
    const scale = bet / fixtureBet;
    const spin = {
      ...outcome,
      requestId: request.requestId,
      bet,
      win: outcome.win * scale,
      winLines: outcome.winLines.map((line) => ({
        ...line,
        amount: line.amount * scale,
      })),
    };
    const scatters = spin.reels.flat().filter((symbol) => symbol === 'SCATTER');
    const awarded = awardsByScatterCount[scatters.length];
    if (awarded === undefined) throw new Error('Invalid Scatter count.');

    if (!bonus) {
      const state = { remaining: awarded, total: awarded, totalWin: 0 };
      this.current = {
        balance: balance + spin.win - bet,
        nextBaseIndex: (nextBaseIndex + 1) % baseSpins.length,
        bonus: awarded ? { ...state, bet, nextIndex: 0 } : null,
      };
      return {
        ...spin,
        mode: GameMode.Base,
        balance: this.current.balance,
        freeSpins: awarded ? { ...state, awarded, event: 'TRIGGER' } : null,
      };
    }

    const state = {
      remaining: bonus.remaining - 1 + awarded,
      total: bonus.total + awarded,
      totalWin: bonus.totalWin + spin.win,
    };
    const finished = state.remaining === 0;
    this.current = {
      balance: finished ? balance + state.totalWin : balance,
      nextBaseIndex,
      bonus: finished
        ? null
        : { ...state, bet, nextIndex: bonus.nextIndex + 1 },
    };
    return {
      ...spin,
      mode: GameMode.FreeSpins,
      balance: this.current.balance,
      freeSpins: {
        ...state,
        awarded,
        event: finished ? 'FINISH' : awarded ? 'RETRIGGER' : 'CONTINUE',
      },
    };
  }
}
