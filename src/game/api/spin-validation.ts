import { GameMode, type SpinResult } from './spin-result';

export type Outcome = Pick<
  SpinResult,
  'reels' | 'win' | 'winType' | 'winLines'
>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isWinLine(line: unknown): boolean {
  return (
    isRecord(line) &&
    Number.isInteger(line.lineId) &&
    typeof line.paySymbol === 'string' &&
    isCount(line.amount) &&
    Array.isArray(line.positions) &&
    line.positions.every(
      (position: unknown) =>
        Array.isArray(position) &&
        position.length === 2 &&
        Number.isInteger(position[0]) &&
        position[0] >= 0 &&
        position[0] < 5 &&
        Number.isInteger(position[1]) &&
        position[1] >= 0 &&
        position[1] < 3,
    )
  );
}

export function isOutcome(value: unknown): value is Outcome {
  return (
    isRecord(value) &&
    Array.isArray(value.reels) &&
    value.reels.length === 5 &&
    value.reels.every(
      (reel: unknown) =>
        Array.isArray(reel) &&
        reel.length === 3 &&
        reel.every((symbol) => typeof symbol === 'string'),
    ) &&
    isCount(value.win) &&
    (value.winType === 'NONE' ||
      value.winType === 'NORMAL' ||
      value.winType === 'BIG_WIN' ||
      value.winType === 'MEGA_WIN') &&
    Array.isArray(value.winLines) &&
    value.winLines.every(isWinLine)
  );
}

export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isSpinResult(value: unknown): value is SpinResult {
  if (!isRecord(value)) return false;

  const { requestId, bet, balance, mode, freeSpins: bonus } = value;
  if (
    typeof requestId !== 'string' ||
    !requestId ||
    !isCount(bet) ||
    bet === 0 ||
    !isCount(balance) ||
    !isOutcome(value)
  ) {
    return false;
  }

  if (bonus === null) return mode === GameMode.Base;
  if (
    !isRecord(bonus) ||
    !isCount(bonus.remaining) ||
    !isCount(bonus.total) ||
    !isCount(bonus.awarded) ||
    !isCount(bonus.totalWin) ||
    bonus.remaining > bonus.total
  ) {
    return false;
  }

  if (mode === GameMode.Base) {
    return bonus.event === 'TRIGGER' && bonus.remaining > 0;
  }
  if (mode !== GameMode.FreeSpins) return false;
  if (bonus.remaining === 0) return bonus.event === 'FINISH';
  return bonus.event === 'CONTINUE' || bonus.event === 'RETRIGGER';
}
