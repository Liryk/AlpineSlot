import { afterEach, expect, it, vi } from 'vitest';
import { GameMode } from '../../../src/game/api/spin-result';
import anticipation from '../../../src/infrastructure/mock/fixtures/base/anticipation.json';
import { MockSpinApi } from '../../../src/infrastructure/mock/mock-spin-api';
import { MockSpinSession } from '../../../src/infrastructure/mock/mock-spin-session';
import * as scenario from '../../../src/infrastructure/mock/spin-scenario';

afterEach(() => vi.restoreAllMocks());

it.each([
  [3, 5],
  [4, 8],
  [5, 12],
])('awards %i Scatters with %i free spins', (count, awarded) => {
  const scatter = ['SCATTER', 'A', 'K'] as const;
  const regular = ['Q', 'J', '10'] as const;
  vi.spyOn(scenario, 'baseSpins', 'get').mockReturnValue([
    {
      ...scenario.baseSpins[0],
      reels: [
        scatter,
        scatter,
        scatter,
        count >= 4 ? scatter : regular,
        count === 5 ? scatter : regular,
      ],
    },
  ]);
  const session = new MockSpinSession(1_000);
  const trigger = session.settle({ requestId: 'trigger', bet: 100 });
  expect(trigger.freeSpins).toEqual({
    event: 'TRIGGER',
    awarded,
    remaining: awarded,
    total: awarded,
    totalWin: 0,
  });
});

it('scales the win by bet and settles each request ID only once', async () => {
  const api = new MockSpinApi(1_000);
  const winningRequest = { requestId: 'spin-2', bet: 50 };
  const [first, winning, duplicate, multiple, next] = await Promise.all([
    api.spin({ requestId: 'spin-1', bet: 100 }),
    api.spin(winningRequest),
    api.spin(winningRequest),
    api.spin({ requestId: 'spin-3', bet: 50 }),
    api.spin({ requestId: 'spin-4', bet: 100 }),
  ]);

  expect(first.balance).toBe(900);
  expect(winning).toMatchObject({
    win: 150,
    winType: 'NORMAL',
    winLines: [{ paySymbol: 'A', amount: 150 }],
    balance: 1_000,
  });
  expect(duplicate).toEqual(winning);
  expect(multiple).toMatchObject({
    win: 250,
    winLines: [
      { paySymbol: 'A', amount: 150 },
      { paySymbol: 'K', amount: 100 },
    ],
    balance: 1_200,
  });
  expect(multiple.reels[1][1]).toBe('WILD');
  for (const line of multiple.winLines) {
    expect(line.positions).toContainEqual([1, 1]);
  }
  expect(next.balance).toBe(1_100);
  expect(next.reels).toEqual(anticipation.reels);
});

it('keeps the entry bet through a last-spin retrigger and pays Total Win once', async () => {
  const api = new MockSpinApi(1_000);
  const spin = (index: number, bet: number) =>
    api.spin({ requestId: `spin-${index}`, bet });

  const paid = await Promise.all(
    Array.from({ length: 6 }, (_, i) => spin(i + 1, 50)),
  );
  const trigger = paid[5];
  expect(trigger).toMatchObject({
    balance: 2_500,
    win: 150,
    freeSpins: { event: 'TRIGGER', totalWin: 0 },
  });

  // Changing the requested bet during the bonus must not change its payouts.
  const bonus = await Promise.all(
    Array.from({ length: 10 }, (_, i) => spin(i + 7, 100)),
  );
  for (const result of bonus.slice(0, -1)) {
    expect(result).toMatchObject({
      mode: GameMode.FreeSpins,
      bet: 50,
      balance: trigger.balance,
    });
  }
  expect(bonus[3].freeSpins?.remaining).toBe(1);
  expect(bonus[4].freeSpins).toEqual({
    event: 'RETRIGGER',
    awarded: 5,
    remaining: 5,
    total: 10,
    totalWin: 4_500,
  });
  expect(bonus[9]).toMatchObject({
    balance: 8_350,
    freeSpins: { event: 'FINISH', remaining: 0, totalWin: 5_850 },
  });
  const [duplicate, next] = await Promise.all([spin(16, 100), spin(17, 50)]);
  expect(duplicate).toEqual(bonus[9]);
  expect(next).toMatchObject({
    mode: GameMode.Base,
    balance: 8_300,
    freeSpins: null,
  });
});
