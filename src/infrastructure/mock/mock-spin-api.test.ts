import { expect, it } from 'vitest';
import anticipation from './anticipation.json';
import { MockSpinApi } from './mock-spin-api';

it('scales the win by bet and settles each request ID only once', async () => {
  const api = new MockSpinApi(1_000);
  const winningRequest = { requestId: 'spin-2', bet: 50 };
  const [first, winning, duplicate, next] = await Promise.all([
    api.spin({ requestId: 'spin-1', bet: 100 }),
    api.spin(winningRequest),
    api.spin(winningRequest),
    api.spin({ requestId: 'spin-3', bet: 100 }),
  ]);

  expect(first.balance).toBe(900);
  expect(winning).toMatchObject({
    win: 150,
    winType: 'NORMAL',
    winLines: [{ paySymbol: 'A', amount: 150 }],
    balance: 1_000,
  });
  expect(duplicate).toEqual(winning);
  expect(next.balance).toBe(900);
  expect(next.reels).toEqual(anticipation.reels);
});
