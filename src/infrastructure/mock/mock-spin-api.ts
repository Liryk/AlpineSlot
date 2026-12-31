import type { SpinApi, SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import anticipation from './anticipation.json';
import noWin from './no-win.json';

type NoWinOutcome = Pick<SpinResult, 'reels'> & {
  readonly mode: 'BASE';
  readonly win: 0;
  readonly winType: 'NONE';
  readonly winLines: readonly [];
  readonly freeSpins: null;
};

const outcomes = [noWin, anticipation] as unknown as readonly NoWinOutcome[];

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

    this.balance -= bet;
    const result: SpinResult = {
      ...outcomes[this.nextOutcomeIndex],
      requestId,
      bet,
      balance: this.balance,
    };
    this.results.set(requestId, result);
    this.nextOutcomeIndex = (this.nextOutcomeIndex + 1) % outcomes.length;
    return result;
  }
}
