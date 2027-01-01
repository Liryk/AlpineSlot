import type { SpinApi, SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import type { SettledSpin } from './mock-session-snapshot';
import { MockSpinSession } from './mock-spin-session';

export class MockSpinApi implements SpinApi {
  private readonly session: MockSpinSession;
  private readonly results = new Map<string, SettledSpin>();

  constructor(balance: number) {
    this.session = new MockSpinSession(balance);
  }

  async spin(request: SpinRequest): Promise<SpinResult> {
    const result = this.getOrSettle(request);
    await new Promise<void>((resolve) => setTimeout(resolve, 300));
    return structuredClone(result);
  }

  private getOrSettle(request: SpinRequest): SpinResult {
    const { requestId, bet } = request;
    const previous = this.results.get(requestId);
    if (previous) {
      if (previous.requestedBet !== bet) {
        throw new Error('Cannot reuse a spin request ID with a different bet.');
      }
      return previous.result;
    }

    const result = this.session.settle(request);
    this.results.set(requestId, { requestedBet: bet, result });
    return result;
  }
}
