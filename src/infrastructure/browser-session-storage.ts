import type { SessionStorage } from '../game/api/session-storage';
import { isClientSession } from '../game/client-session';
import { isMockSessionSnapshot } from './mock/mock-session-snapshot';

export class BrowserSessionStorage<T> implements SessionStorage<T> {
  constructor(
    private readonly key: string,
    private readonly isSession: (value: unknown) => value is T,
  ) {}

  load(): T | null {
    const raw = sessionStorage.getItem(this.key);
    if (raw === null) return null;

    const value: unknown = JSON.parse(raw);
    if (!this.isSession(value)) {
      throw new Error(`Invalid session data for ${this.key}.`);
    }
    return value;
  }

  save(session: T): void {
    sessionStorage.setItem(this.key, JSON.stringify(session));
  }
}

export const clientSessionStorage = new BrowserSessionStorage(
  'slot-demo:v1:client',
  isClientSession,
);

export const mockSessionStorage = new BrowserSessionStorage(
  'slot-demo:v1:mock',
  isMockSessionSnapshot,
);
