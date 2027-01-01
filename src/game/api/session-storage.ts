export interface SessionStorage<T> {
  load(): T | null;
  save(session: T): void;
}
