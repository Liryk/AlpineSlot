import type { SessionStorage } from '../../game/api/session-storage';
import type { SpinApi, SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import type { MockSessionSnapshot } from './mock-session-snapshot';
import { MockSpinHistory } from './mock-spin-history';
import { MockSpinSession } from './mock-spin-session';
import { baseSpins, freeSpins } from './spin-scenario';

export class MockSpinApi implements SpinApi {
  private session: MockSpinSession;
  private history: MockSpinHistory;

  constructor(
    initialBalance: number,
    private readonly storage?: SessionStorage<MockSessionSnapshot>,
  ) {
    const snapshot = storage?.load();
    if (!snapshot) {
      this.session = new MockSpinSession(initialBalance);
      this.history = new MockSpinHistory();
      return;
    }

    if (
      snapshot.nextBaseIndex >= baseSpins.length ||
      (snapshot.bonus && snapshot.bonus.nextIndex >= freeSpins.length)
    ) {
      throw new Error('Saved spin position is outside the demo scenario.');
    }

    const { results, ...state } = snapshot;
    this.session = new MockSpinSession(state);
    this.history = new MockSpinHistory(results);
    if (this.history.size < results.length) {
      storage?.save({ ...state, results: this.history.toArray() });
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
    const previous = this.history.lookup(request);
    if (previous) return previous;

    const nextSession = new MockSpinSession(this.session.state);
    const result = nextSession.settle(request);
    const nextHistory = this.history.withResult({
      requestedBet: request.bet,
      result,
    });

    this.storage?.save({
      ...nextSession.state,
      results: nextHistory.toArray(),
    });
    this.session = nextSession;
    this.history = nextHistory;
    return result;
  }
}
