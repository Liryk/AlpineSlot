export interface SessionStorage<T> {
  load(): T | null;
  save(session: T): void;
}

export class SessionStorageError extends Error {
  override readonly name = 'SessionStorageError';

  constructor(
    readonly kind: 'read' | 'write' | 'invalid-data',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
