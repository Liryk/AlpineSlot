import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  BrowserSessionStorage,
  clientSessionStorage,
  mockSessionStorage,
} from '../../src/infrastructure/browser-session-storage';
import { SessionStorageError } from '../../src/game/api/session-storage';
import { isClientSession } from '../../src/game/client-session';
import { GameSession } from '../../src/infrastructure/game-session';
import { MockSpinApi } from '../../src/infrastructure/mock/mock-spin-api';
import { MockSpinSession } from '../../src/infrastructure/mock/mock-spin-session';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each(['{', '{"phase":"Idle","bet":42,"lastResult":null}'])(
  'distinguishes missing data from an invalid client session: %s',
  (raw) => {
    const storage = new BrowserSessionStorage('client', isClientSession);
    expect(storage.load()).toBeNull();
    sessionStorage.setItem('client', raw);
    expect(() => storage.load()).toThrow(
      expect.objectContaining({ kind: 'invalid-data' }),
    );
    expect(sessionStorage.getItem('client')).toBe(raw);
  },
);

it('distinguishes denied access from a missing session', () => {
  const cause = new DOMException('Access denied', 'SecurityError');
  vi.spyOn(sessionStorage, 'getItem').mockImplementationOnce(() => {
    throw cause;
  });
  expect(() => clientSessionStorage.load()).toThrow(
    expect.objectContaining({ kind: 'read', cause }),
  );
});

it('switches both stores to memory if the second read is denied', () => {
  const saved = { phase: 'Idle', bet: 50, lastResult: null } as const;
  clientSessionStorage.save(saved);
  vi.spyOn(mockSessionStorage, 'load').mockImplementationOnce(() => {
    throw new SessionStorageError('read', 'Access denied');
  });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const session = GameSession.open();
  expect(session.client.load()).toBeNull();

  session.client.save({ ...saved, bet: 200 });
  session.mock.save({
    balance: 1_000,
    bonus: null,
    nextBaseIndex: 0,
    results: [],
  });
  expect(session.client.load()).toEqual({ ...saved, bet: 200 });
  expect(session.mock.load()?.balance).toBe(1_000);
  expect(clientSessionStorage.load()).toEqual(saved);
  expect(mockSessionStorage.load()).toBeNull();
});

it('rejects inconsistent progress without overwriting either snapshot', () => {
  const mock = saveHistory(7);
  const lastResult = mock.results[6].result;
  const client = { phase: 'Idle', bet: 100, lastResult } as const;
  clientSessionStorage.save(client);
  expect(GameSession.open().client.load()).toEqual(client);

  const stale = { ...mock, balance: mock.balance + 100 };
  mockSessionStorage.save(stale);
  expect(() => GameSession.open()).toThrow(
    expect.objectContaining({ kind: 'invalid-data' }),
  );
  expect(clientSessionStorage.load()).toEqual(client);
  expect(mockSessionStorage.load()).toEqual(stale);
});

it('persists settlement before delivery and keeps the pending request separate', async () => {
  const request = { requestId: 'pending', bet: 100 };
  const pending = {
    phase: 'Pending',
    request,
    quickStopRequested: true,
    lastResult: null,
  } as const;
  clientSessionStorage.save(pending);
  const first = new MockSpinApi(1_000, GameSession.open().mock).spin(request);
  const restored = new MockSpinApi(1_000, GameSession.open().mock);
  expect(restored.balance).toBe(900);
  expect(clientSessionStorage.load()).toEqual(pending);

  const duplicate = restored.spin(request);
  await vi.runAllTimersAsync();
  expect(await duplicate).toEqual(await first);
  await expect(restored.spin({ ...request, bet: 50 })).rejects.toThrow(
    'different bet',
  );
  expect(mockSessionStorage.load()).toMatchObject({
    balance: 900,
    nextBaseIndex: 1,
    results: [{ requestedBet: 100, result: { requestId: 'pending' } }],
  });
});

it('does not advance the session or cache a result if saving fails', async () => {
  const api = new MockSpinApi(1_000, mockSessionStorage);
  const request = { requestId: 'unsaved', bet: 100 };
  const cause = new DOMException('Storage full', 'QuotaExceededError');
  vi.spyOn(sessionStorage, 'setItem').mockImplementationOnce(() => {
    throw cause;
  });
  const pending = api.spin(request);
  await expect(pending).rejects.toBeInstanceOf(SessionStorageError);
  await expect(pending).rejects.toMatchObject({ kind: 'write', cause });
  expect(api.balance).toBe(1_000);
  expect(mockSessionStorage.load()).toBeNull();

  const retry = api.spin(request);
  await vi.runAllTimersAsync();
  await expect(retry).resolves.toMatchObject({ balance: 900, win: 0 });
  expect(mockSessionStorage.load()?.results).toHaveLength(1);
});

it('restores a retrigger and credits the final free spin only once across reloads', async () => {
  const api = new MockSpinApi(1_000, mockSessionStorage);
  const request = (n: number) => ({
    requestId: `spin-${n}`,
    bet: n <= 6 ? 50 : 100,
  });
  const first = Promise.all(
    Array.from({ length: 11 }, (_, i) => api.spin(request(i + 1))),
  );
  await vi.runAllTimersAsync();
  const retrigger = (await first)[10];
  const restored = new MockSpinApi(1_000, mockSessionStorage);
  const replay = restored.spin(request(11));
  expect(mockSessionStorage.load()?.bonus).toEqual({
    bet: 50,
    remaining: 5,
    total: 10,
    totalWin: 4_500,
    nextIndex: 5,
  });
  const remaining = Promise.all(
    Array.from({ length: 5 }, (_, i) => restored.spin(request(i + 12))),
  );
  await vi.runAllTimersAsync();
  expect(await replay).toEqual(retrigger);
  const finish = (await remaining)[4];
  expect(finish).toMatchObject({
    balance: 8_350,
    bet: 50,
    freeSpins: { event: 'FINISH', totalWin: 5_850 },
  });

  const afterBonus = new MockSpinApi(1_000, mockSessionStorage);
  const duplicate = afterBonus.spin(request(16));
  await vi.runAllTimersAsync();
  expect(await duplicate).toEqual(finish);
  expect(afterBonus.balance).toBe(8_350);
  expect(mockSessionStorage.load()?.results).toHaveLength(16);
});

function requestFor(n: number) {
  return { requestId: `spin-${n}`, bet: 100 };
}

function saveHistory(count: number) {
  const session = new MockSpinSession(1_000);
  const results = Array.from({ length: count }, (_, index) => {
    const request = requestFor(index + 1);
    return { requestedBet: request.bet, result: session.settle(request) };
  });
  const snapshot = { ...session.state, results };
  mockSessionStorage.save(snapshot);
  return snapshot;
}

async function spin(api: MockSpinApi, n: number) {
  const pending = api.spin(requestFor(n));
  await vi.runAllTimersAsync();
  return pending;
}

it('evicts the oldest of 32 results even after a cache hit', async () => {
  const saved = saveHistory(32);
  const api = new MockSpinApi(1_000, mockSessionStorage);

  expect(await spin(api, 1)).toEqual(saved.results[0].result);
  expect(api.balance).toBe(saved.balance);
  const next = await spin(api, 33);
  expect(mockSessionStorage.load()?.results).toEqual([
    ...saved.results.slice(1),
    { requestedBet: 100, result: next },
  ]);

  // An evicted ID is a new request, including in the live API.
  expect(await spin(api, 1)).not.toEqual(saved.results[0].result);
});

it('trims legacy history on restore and preserves the current session', async () => {
  const saved = saveHistory(40);
  const api = new MockSpinApi(1_000, mockSessionStorage);
  const trimmed = { ...saved, results: saved.results.slice(8) };
  expect(mockSessionStorage.load()).toEqual(trimmed);

  expect(await spin(api, 9)).toEqual(saved.results[8].result);
  expect(api.balance).toBe(saved.balance);
  expect(await spin(api, 8)).not.toEqual(saved.results[7].result);
  expect(mockSessionStorage.load()?.results).toHaveLength(32);
});

it('keeps the oldest result available when saving a full cache fails', async () => {
  const saved = saveHistory(32);
  const api = new MockSpinApi(1_000, mockSessionStorage);
  vi.spyOn(mockSessionStorage, 'save').mockImplementationOnce(() => {
    throw new Error('Storage full');
  });

  await expect(api.spin(requestFor(33))).rejects.toThrow('Storage full');
  expect(await spin(api, 1)).toEqual(saved.results[0].result);
  expect(api.balance).toBe(saved.balance);
  expect(mockSessionStorage.load()).toEqual(saved);
});

it('rejects duplicate IDs even outside the retained history', () => {
  const saved = saveHistory(33);
  mockSessionStorage.save({
    ...saved,
    results: [saved.results[1], ...saved.results],
  });
  expect(() => new MockSpinApi(1_000, mockSessionStorage)).toThrow(
    'Duplicate request ID',
  );
});
