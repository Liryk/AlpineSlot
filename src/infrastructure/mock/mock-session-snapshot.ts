import type { SpinResult } from '../../game/api/spin-result';
import {
  isCount,
  isRecord,
  isSpinResult,
} from '../../game/api/spin-validation';

export interface Bonus {
  readonly bet: number;
  readonly remaining: number;
  readonly total: number;
  readonly totalWin: number;
  readonly nextIndex: number;
}

export interface SettledSpin {
  readonly requestedBet: number;
  readonly result: SpinResult;
}

export interface MockSessionState {
  readonly balance: number;
  readonly nextBaseIndex: number;
  readonly bonus: Bonus | null;
}

export interface MockSessionSnapshot extends MockSessionState {
  readonly results: readonly SettledSpin[];
}

function isBonus(value: unknown): value is Bonus {
  return (
    isRecord(value) &&
    isCount(value.bet) &&
    value.bet > 0 &&
    isCount(value.remaining) &&
    value.remaining > 0 &&
    isCount(value.total) &&
    value.remaining <= value.total &&
    isCount(value.totalWin) &&
    isCount(value.nextIndex)
  );
}

function isSettledSpin(value: unknown): value is SettledSpin {
  return (
    isRecord(value) &&
    isCount(value.requestedBet) &&
    value.requestedBet > 0 &&
    isSpinResult(value.result)
  );
}

export function isMockSessionSnapshot(
  value: unknown,
): value is MockSessionSnapshot {
  return (
    isRecord(value) &&
    isCount(value.balance) &&
    isCount(value.nextBaseIndex) &&
    (value.bonus === null || isBonus(value.bonus)) &&
    Array.isArray(value.results) &&
    value.results.every(isSettledSpin)
  );
}
