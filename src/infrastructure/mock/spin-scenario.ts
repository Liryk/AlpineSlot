import { isOutcome, type Outcome } from '../../game/api/spin-validation';
import anticipation from './fixtures/base/anticipation.json';
import bigWin from './fixtures/base/big-win.json';
import trigger from './fixtures/base/free-spins-trigger.json';
import multipleWin from './fixtures/base/multiple-win.json';
import noWin from './fixtures/base/no-win.json';
import singleWin from './fixtures/base/single-win.json';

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
