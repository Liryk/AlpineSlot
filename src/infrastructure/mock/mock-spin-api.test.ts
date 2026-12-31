import { expect, it } from 'vitest';
import anticipation from './anticipation.json';
import { MockSpinApi } from './mock-spin-api';

it('charges and advances the scenario only once per request ID', async () => {
  const api = new MockSpinApi(1_000);
  const request = { requestId: 'spin-1', bet: 100 };
  const [first, duplicate, next] = await Promise.all([
    api.spin(request),
    api.spin(request),
    api.spin({ requestId: 'spin-2', bet: 100 }),
  ]);

  expect(first.balance).toBe(900);
  expect(duplicate).toEqual(first);
  expect(next.balance).toBe(800);
  expect(next.reels).toEqual(anticipation.reels);
});
