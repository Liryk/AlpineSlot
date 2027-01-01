import type { SessionStorage } from '../../game/api/session-storage';
import type { SpinApi, SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import type { MockSessionSnapshot, SettledSpin } from './mock-session-snapshot';
import { MockSpinSession } from './mock-spin-session';
import { baseSpins, freeSpins } from './spin-scenario';

export class MockSpinApi implements SpinApi {
  private session: MockSpinSession;
  private readonly results = new Map<string, SettledSpin>();

  constructor(
    initialBalance: number,
    private readonly storage?: SessionStorage<MockSessionSnapshot>,
  ) {
    const snapshot = storage?.load();
    this.session = new MockSpinSession(snapshot ?? initialBalance);
    if (!snapshot) return;

    if (
      snapshot.nextBaseIndex >= baseSpins.length ||
      (snapshot.bonus && snapshot.bonus.nextIndex >= freeSpins.length)
    ) {
      throw new Error('Saved spin position is outside the demo scenario.');
    }
    for (const entry of snapshot.results) {
      const { requestId } = entry.result;
      if (this.results.has(requestId)) {
        throw new Error('Duplicate request ID in the saved spin history.');
      }
      this.results.set(requestId, entry);
    }
  }

  get balance(): number {
    return this.session.state.balance;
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

    const nextSession = new MockSpinSession(this.session.state);
    const result = nextSession.settle(request);
    const entry = { requestedBet: bet, result };
    this.storage?.save({
      ...nextSession.state,
      results: [...this.results.values(), entry],
    });
    this.session = nextSession;
    this.results.set(requestId, entry);
    return result;
  }
}
