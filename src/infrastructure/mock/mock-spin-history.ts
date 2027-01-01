import type { SpinRequest } from '../../game/api/spin-api';
import type { SpinResult } from '../../game/api/spin-result';
import type { SettledSpin } from './mock-session-snapshot';

export class MockSpinHistory {
  private static readonly capacity = 32;
  private readonly results = new Map<string, SettledSpin>();

  constructor(entries: readonly SettledSpin[] = []) {
    for (const entry of entries) {
      const { requestId } = entry.result;
      if (this.results.has(requestId)) {
        throw new Error('Duplicate request ID in the saved spin history.');
      }
      this.results.set(requestId, entry);
    }

    for (const id of this.results.keys()) {
      if (this.results.size <= MockSpinHistory.capacity) break;
      this.results.delete(id);
    }
  }

  get size(): number {
    return this.results.size;
  }

  lookup({ requestId, bet }: SpinRequest): SpinResult | undefined {
    const previous = this.results.get(requestId);
    if (previous && previous.requestedBet !== bet) {
      throw new Error('Cannot reuse a spin request ID with a different bet.');
    }
    return previous?.result;
  }

  withResult(entry: SettledSpin): MockSpinHistory {
    return new MockSpinHistory([...this.results.values(), entry]);
  }

  toArray(): SettledSpin[] {
    return [...this.results.values()];
  }
}
