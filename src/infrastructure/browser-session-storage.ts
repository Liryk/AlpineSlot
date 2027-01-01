import {
  SessionStorageError,
  type SessionStorage,
} from '../game/api/session-storage';
import { isClientSession } from '../game/client-session';
import { isMockSessionSnapshot } from './mock/mock-session-snapshot';

export class BrowserSessionStorage<T> implements SessionStorage<T> {
  constructor(
    private readonly key: string,
    private readonly isSession: (value: unknown) => value is T,
  ) {}

  load(): T | null {
    let raw: string | null;
    try {
      raw = sessionStorage.getItem(this.key);
    } catch (cause) {
      throw new SessionStorageError('read', `Could not read ${this.key}.`, {
        cause,
      });
    }
    if (raw === null) return null;

    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch (cause) {
      throw new SessionStorageError(
        'invalid-data',
        `Invalid JSON for ${this.key}.`,
        { cause },
      );
    }
    if (!this.isSession(value)) {
      throw new SessionStorageError(
        'invalid-data',
        `Invalid session data for ${this.key}.`,
      );
    }
    return value;
  }

  save(session: T): void {
    try {
      sessionStorage.setItem(this.key, JSON.stringify(session));
    } catch (cause) {
      throw new SessionStorageError('write', `Could not save ${this.key}.`, {
        cause,
      });
    }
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
