import type { SpinApi, SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import anticipation from './anticipation.json';
import bigWin from './big-win.json';
import megaWin from './mega-win.json';
import multipleWin from './multiple-win.json';
import noWin from './no-win.json';
import singleWin from './single-win.json';

type BaseOutcome = Pick<
  SpinResult,
  'reels' | 'win' | 'winType' | 'winLines'
> & {
  readonly mode: 'BASE';
  readonly freeSpins: null;
};

const fixtureBet = 100;
const outcomes = [
  noWin,
  singleWin,
  multipleWin,
  anticipation,
  bigWin,
  megaWin,
] as unknown as readonly BaseOutcome[];

export class MockSpinApi implements SpinApi {
  private readonly results = new Map<string, SpinResult>();
  private nextOutcomeIndex = 0;

  constructor(private balance: number) {}

  async spin(request: SpinRequest): Promise<SpinResult> {
    const result = this.settleSpin(request);
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
    return structuredClone(result);
  }

  private settleSpin({ requestId, bet }: SpinRequest): SpinResult {
    const previous = this.results.get(requestId);

    if (previous) {
      if (previous.bet !== bet) {
        throw new Error('Cannot reuse a spin request ID with a different bet.');
      }

      return previous;
    }

    const outcome = outcomes[this.nextOutcomeIndex];
    const betScale = bet / fixtureBet;
    const win = outcome.win * betScale;
    const result: SpinResult = {
      ...outcome,
      requestId,
      bet,
      win,
      winLines: outcome.winLines.map((line) => ({
        ...line,
        amount: line.amount * betScale,
      })),
      balance: this.balance - bet + win,
    };
    this.balance = result.balance;
    this.results.set(requestId, result);
    this.nextOutcomeIndex = (this.nextOutcomeIndex + 1) % outcomes.length;
    return result;
  }
}
