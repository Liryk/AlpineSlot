import {
  SessionStorageError,
  type SessionStorage,
} from '../game/api/session-storage';
import type { ClientSession } from '../game/client-session';
import {
  clientSessionStorage,
  mockSessionStorage,
} from './browser-session-storage';
import { MemorySessionStorage } from './memory-session-storage';
import type { MockSessionSnapshot } from './mock/mock-session-snapshot';

export class GameSession {
  private constructor(
    readonly client: SessionStorage<ClientSession>,
    readonly mock: SessionStorage<MockSessionSnapshot>,
  ) {}

  static open(): GameSession {
    try {
      const client = clientSessionStorage.load();
      const mock = mockSessionStorage.load();
      if (!this.isConsistent(client, mock)) {
        throw new SessionStorageError(
          'invalid-data',
          'Client and mock sessions are out of sync.',
        );
      }
      return new GameSession(
        this.connect(clientSessionStorage, client),
        this.connect(mockSessionStorage, mock),
      );
    } catch (error) {
      if (!(error instanceof SessionStorageError) || error.kind !== 'read')
        throw error;
      console.warn(
        'Session storage unavailable. Progress will be lost on reload.',
        error,
      );
      return new GameSession(
        new MemorySessionStorage<ClientSession>(),
        new MemorySessionStorage<MockSessionSnapshot>(),
      );
    }
  }

  private static isConsistent(
    client: ClientSession | null,
    mock: MockSessionSnapshot | null,
  ): boolean {
    // A bet change or the first pending request can precede any settlement.
    if (!mock)
      return !client || (client.phase !== 'Presenting' && !client.lastResult);

    let expected = mock.results.at(-1);
    if (!client || !expected || expected.result.balance !== mock.balance)
      return false;

    const remaining = expected.result.freeSpins?.remaining ?? 0;
    if (remaining !== (mock.bonus?.remaining ?? 0)) return false;

    if (
      client.phase !== 'Presenting' &&
      client.lastResult?.freeSpins?.remaining
    ) {
      const bet = client.phase === 'Pending' ? client.request.bet : client.bet;
      if (bet !== client.lastResult.bet) return false;
    }

    if (client.phase === 'Pending') {
      const { requestId, bet } = client.request;
      // The mock may have settled this spin before its reply reached the client.
      if (expected.result.requestId === requestId) {
        if (expected.requestedBet !== bet || expected.result.bet !== bet)
          return false;
        expected = mock.results.at(-2);
      } else if (
        mock.results.some(({ result }) => result.requestId === requestId)
      ) {
        return false;
      }
    }

    const saved =
      client.phase === 'Presenting' ? client.result : client.lastResult;
    return (
      saved?.requestId === expected?.result.requestId &&
      saved?.balance === expected?.result.balance &&
      saved?.bet === expected?.result.bet &&
      saved?.freeSpins?.remaining === expected?.result.freeSpins?.remaining
    );
  }

  // Both consumers must start from the same validated pair, even across asset loading.
  private static connect<T>(
    storage: SessionStorage<T>,
    initial: T | null,
  ): SessionStorage<T> {
    let snapshot: T | null | undefined = initial;
    return {
      load: () =>
        snapshot === undefined ? storage.load() : structuredClone(snapshot),
      save(value) {
        storage.save(value);
        snapshot = undefined;
      },
    };
  }
}
