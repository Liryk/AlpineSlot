import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  BrowserSessionStorage,
  clientSessionStorage,
  mockSessionStorage,
} from '../../src/infrastructure/browser-session-storage';
import { isClientSession } from '../../src/game/client-session';
import { MockSpinApi } from '../../src/infrastructure/mock/mock-spin-api';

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
    expect(() => storage.load()).toThrow();
    expect(sessionStorage.getItem('client')).toBe(raw);
  },
);

it('persists settlement before delivery and keeps the pending request separate', async () => {
  const request = { requestId: 'pending', bet: 100 };
  const pending = {
    phase: 'Pending',
    request,
    quickStopRequested: true,
    lastResult: null,
  } as const;
  clientSessionStorage.save(pending);
  const first = new MockSpinApi(1_000, mockSessionStorage).spin(request);
  const restored = new MockSpinApi(1_000, mockSessionStorage);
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
  vi.spyOn(mockSessionStorage, 'save').mockImplementationOnce(() => {
    throw new Error('Storage full');
  });
  await expect(api.spin(request)).rejects.toThrow('Storage full');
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
