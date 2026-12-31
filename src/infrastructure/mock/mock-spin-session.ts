import type { SpinRequest } from '../../game/api/spin-api';
import { GameMode, type SpinResult } from '../../game/api/spin-result';
import { baseSpins, freeSpins } from './spin-scenario';

const fixtureBet = 100;
const awardsByScatterCount = [0, 0, 0, 5, 8, 12];

interface Bonus {
  readonly bet: number;
  readonly remaining: number;
  readonly total: number;
  readonly totalWin: number;
  readonly nextIndex: number;
}

export class MockSpinSession {
  private nextBaseIndex = 0;
  private bonus?: Bonus;

  constructor(private balance: number) {}

  settle(request: SpinRequest): SpinResult {
    const bonus = this.bonus;
    const outcome = bonus
      ? freeSpins[bonus.nextIndex]
      : baseSpins[this.nextBaseIndex];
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
      this.balance += spin.win - bet;
      this.nextBaseIndex = (this.nextBaseIndex + 1) % baseSpins.length;
      const state = { remaining: awarded, total: awarded, totalWin: 0 };
      if (awarded) this.bonus = { ...state, bet, nextIndex: 0 };
      return {
        ...spin,
        mode: GameMode.Base,
        balance: this.balance,
        freeSpins: awarded ? { ...state, awarded, event: 'TRIGGER' } : null,
      };
    }

    const state = {
      remaining: bonus.remaining - 1 + awarded,
      total: bonus.total + awarded,
      totalWin: bonus.totalWin + spin.win,
    };
    const finished = state.remaining === 0;
    if (finished) {
      this.balance += state.totalWin;
      this.bonus = undefined;
    } else {
      this.bonus = { ...state, bet, nextIndex: bonus.nextIndex + 1 };
    }
    return {
      ...spin,
      mode: GameMode.FreeSpins,
      balance: this.balance,
      freeSpins: {
        ...state,
        awarded,
        event: finished ? 'FINISH' : awarded ? 'RETRIGGER' : 'CONTINUE',
      },
    };
  }
}
