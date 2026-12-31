import type { SpinResult } from '../../game/api/spin-result';
import anticipation from './fixtures/base/anticipation.json';
import bigWin from './fixtures/base/big-win.json';
import trigger from './fixtures/base/free-spins-trigger.json';
import multipleWin from './fixtures/base/multiple-win.json';
import noWin from './fixtures/base/no-win.json';
import singleWin from './fixtures/base/single-win.json';

type Outcome = Pick<SpinResult, 'reels' | 'win' | 'winType' | 'winLines'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isWinLine(line: unknown): boolean {
  return (
    isRecord(line) &&
    Number.isInteger(line.lineId) &&
    typeof line.paySymbol === 'string' &&
    Number.isInteger(line.amount) &&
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

function isOutcome(value: unknown): value is Outcome {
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
    Number.isInteger(value.win) &&
    (value.winType === 'NONE' ||
      value.winType === 'NORMAL' ||
      value.winType === 'BIG_WIN' ||
      value.winType === 'MEGA_WIN') &&
    Array.isArray(value.winLines) &&
    value.winLines.every(isWinLine)
  );
}

function readOutcome(value: unknown, name: string): Outcome {
  if (!isOutcome(value)) throw new Error(`Invalid spin fixture: ${name}`);
  const win = value.winLines.reduce((sum, line) => sum + line.amount, 0);
  if (win !== value.win) throw new Error(`Inconsistent payout: ${name}`);
  return value;
}

export const baseSpins = [
  noWin,
  singleWin,
  multipleWin,
  anticipation,
  bigWin,
  trigger,
].map((value, index) => readOutcome(value, `base spin ${index + 1}`));

const freeSpinFiles = import.meta.glob('./fixtures/free-spins/*.json', {
  eager: true,
  import: 'default',
});

export const freeSpins = Object.keys(freeSpinFiles)
  .sort()
  .map((path) => readOutcome(freeSpinFiles[path], path));
