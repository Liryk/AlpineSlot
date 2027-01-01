import {
  SessionStorageError,
  type SessionStorage,
} from '../game/api/session-storage';

export class MemorySessionStorage<T> implements SessionStorage<T> {
  private snapshot: T | null = null;

  load(): T | null {
    return structuredClone(this.snapshot);
  }

  save(session: T): void {
    try {
      this.snapshot = structuredClone(session);
    } catch (cause) {
      throw new SessionStorageError('write', 'Could not clone session data.', {
        cause,
      });
    }
  }
}
