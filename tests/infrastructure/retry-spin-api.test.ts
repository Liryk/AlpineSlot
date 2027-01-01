import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SpinConnectionError, type SpinApi } from '../../src/game/api/spin-api';
import type { SpinResult } from '../../src/game/api/spin-result';
import { MockSpinApi } from '../../src/infrastructure/mock/mock-spin-api';
import { MockSpinSession } from '../../src/infrastructure/mock/mock-spin-session';
import { RetrySpinApi } from '../../src/infrastructure/retry-spin-api';

const request = { requestId: 'spin-1', bet: 100 };
const result = new MockSpinSession(1_000).settle(request);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('retries the same spin after 500 ms and 1000 ms, then clears its timeout', async () => {
  const spin = vi
    .fn<SpinApi['spin']>()
    .mockRejectedValueOnce(new SpinConnectionError('Offline'))
    .mockRejectedValueOnce(new SpinConnectionError('Offline'))
    .mockResolvedValueOnce(result);
  const response = new RetrySpinApi({ spin }).spin(request);

  await vi.advanceTimersByTimeAsync(499);
  expect(spin).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(spin).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(999);
  expect(spin).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  await expect(response).resolves.toEqual(result);
  expect(spin.mock.calls).toEqual([[request], [request], [request]]);
  expect(vi.getTimerCount()).toBe(0);
});

it('recovers a lost reply after settlement without charging the bet twice', async () => {
  const server = new MockSpinApi(1_000);
  const spin = vi
    .fn<SpinApi['spin']>((value) => server.spin(value))
    .mockImplementationOnce(async (value) => {
      await server.spin(value);
      throw new SpinConnectionError('Reply lost');
    });
  const response = new RetrySpinApi({ spin }).spin(request);
  await vi.runAllTimersAsync();
  await expect(response).resolves.toEqual(result);
  expect(spin.mock.calls).toEqual([[request], [request]]);
  expect(server.balance).toBe(900);
});

it('ignores a late reply from the timed-out attempt', async () => {
  let reply!: (result: SpinResult) => void;
  const late = new Promise<SpinResult>((resolve) => {
    reply = resolve;
  });
  const spin = vi
    .fn<SpinApi['spin']>()
    .mockReturnValueOnce(late)
    .mockResolvedValueOnce(result);
  const response = new RetrySpinApi({ spin }).spin(request);

  await vi.advanceTimersByTimeAsync(3_499);
  expect(spin).toHaveBeenCalledTimes(1);
  reply({ ...result, balance: 0 });
  await vi.advanceTimersByTimeAsync(1);
  await expect(response).resolves.toEqual(result);
  expect(spin).toHaveBeenCalledTimes(2);
});

it('reports a connection error after three unanswered attempts', async () => {
  const spin = vi
    .fn<SpinApi['spin']>()
    .mockImplementation(() => new Promise<SpinResult>(() => undefined));
  const response = new RetrySpinApi({ spin }).spin(request);
  const failure = expect(response).rejects.toBeInstanceOf(SpinConnectionError);
  await vi.advanceTimersByTimeAsync(10_500);
  await failure;
  expect(spin).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
});

it('passes storage errors through without retrying', async () => {
  const error = new Error('Storage full');
  const spin = vi.fn<SpinApi['spin']>().mockRejectedValue(error);
  await expect(new RetrySpinApi({ spin }).spin(request)).rejects.toBe(error);
  expect(spin).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});
