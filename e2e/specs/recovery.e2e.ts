import type { Page } from '@playwright/test';
import { isClientSession } from '../../src/game/client-session';
import { isMockSessionSnapshot } from '../../src/infrastructure/mock/mock-session-snapshot';
import { expect, test } from '../fixtures/game.fixture';
import { playToBigWin, playToBonus } from '../scenarios/base-game';

// Inspect both sides of the saved transaction without seeding or editing storage.
async function readSession(page: Page) {
  const saved = await page.evaluate(() => ({
    client: sessionStorage.getItem('slot-demo:v1:client'),
    mock: sessionStorage.getItem('slot-demo:v1:mock'),
  }));
  const client: unknown = JSON.parse(saved.client ?? 'null');
  const mock: unknown = JSON.parse(saved.mock ?? 'null');
  if (!isClientSession(client) || !isMockSessionSnapshot(mock)) {
    throw new Error('Missing or invalid saved spin session');
  }
  return { client, mock };
}

test('restores the balance and the new bet selected after a completed spin', async ({
  game,
}) => {
  await game.increaseBet();
  await game.spin();
  await game.expectSettlement({ balance: 800, bet: 200, win: 0 });
  await game.decreaseBet();
  await game.decreaseBet();
  await game.expectBet(50);

  await game.reload();
  await game.expectSettlement({ balance: 800, bet: 50, win: 0 });
  await game.spin();
  await game.expectSettlement({ balance: 900, bet: 50, win: 150 });
});

test('resumes a pending paid spin by request ID without a second debit', async ({
  game,
  page,
}) => {
  await game.timeoutNextSpinAfterSettlement();
  await game.spin();
  const before = await readSession(page);
  const requestId = before.mock.results[0].result.requestId;
  expect(before.client).toMatchObject({
    phase: 'Pending',
    request: { requestId, bet: 100 },
  });
  expect(before.mock.results).toHaveLength(1);
  expect(before.mock.balance).toBe(900);

  await game.reload();
  await game.expectSettlement({ balance: 900, bet: 100, win: 0 });
  const after = await readSession(page);
  expect(after.client).toMatchObject({
    phase: 'Idle',
    lastResult: { requestId },
  });
  expect(after.mock).toEqual(before.mock);
});

test('replays an interrupted Big Win once without crediting it again', async ({
  game,
  page,
}) => {
  test.setTimeout(75_000);
  const bigWin = await playToBigWin(game, 100);
  expect(bigWin).toMatchObject({ controls: { balance: 3_800, win: 2_500 } });
  const before = await readSession(page);
  expect(before.client).toMatchObject({
    phase: 'Presenting',
    result: { winType: 'BIG_WIN' },
  });

  await game.reload();
  expect(await game.waitForPopup('big-win')).toEqual(bigWin);
  await game.expectSettlement({ balance: 3_800, bet: 100, win: 2_500 });
  expect((await readSession(page)).mock).toEqual(before.mock);

  // A fully presented win must not start another replay.
  await game.reload();
  expect(await game.getSnapshot()).toMatchObject({
    controls: { buttonState: 'ready', balance: 3_800, win: 2_500 },
    popup: null,
  });
});

test('keeps the entry bet, progress and accumulated win during free spins', async ({
  game,
  page,
}) => {
  test.setTimeout(100_000);
  await playToBonus(game, 50);
  // Interrupt the third bonus round after settlement but before the next request.
  const progress = { total: 5, remaining: 2, totalWin: 600 };
  await expect
    .poll(async () => (await readSession(page)).client, {
      timeout: 30_000,
      intervals: [150, 250],
    })
    .toMatchObject({
      phase: 'Presenting',
      result: { mode: 'FREE_SPINS', freeSpins: progress },
    });

  await game.reload();
  expect((await game.getSnapshot()).controls).toMatchObject({
    mode: 'FREE_SPINS',
    bet: 50,
    balance: 2_500,
    freeSpins: progress,
    canIncreaseBet: false,
    canDecreaseBet: false,
  });
  await expect
    .poll(async () => (await game.getSnapshot()).controls, {
      timeout: 15_000,
      intervals: [150, 250],
    })
    .toMatchObject({
      bet: 50,
      balance: 2_500,
      freeSpins: { remaining: 1, total: 5, totalWin: 750 },
    });
});

test('replays Mega Win before retrigger and awards the extra spins only once', async ({
  game,
  page,
}) => {
  test.setTimeout(150_000);
  await playToBonus(game, 100);
  const megaWin = await game.waitForPopup('mega-win', 45_000);
  expect(megaWin).toMatchObject({
    controls: {
      balance: 4_000,
      win: 7_500,
      freeSpins: {
        event: 'RETRIGGER',
        awarded: 5,
        remaining: 5,
        total: 10,
        totalWin: 9_000,
      },
    },
  });
  const before = await readSession(page);
  expect(before.mock.results).toHaveLength(11);

  // The win banner closes before the scatter highlight and retrigger banner.
  await game.waitForPopupToClose();
  await game.reload();
  expect(await game.waitForPopup('mega-win')).toEqual(megaWin);
  expect((await readSession(page)).mock).toEqual(before.mock);
  expect(await game.waitForPopup('free-spins-retrigger')).toMatchObject({
    popup: { title: '5 additional free spins. Continue' },
    controls: { freeSpins: { remaining: 5, total: 10, totalWin: 9_000 } },
  });
  expect(await game.waitForPopup('free-spins-summary', 45_000)).toMatchObject({
    controls: {
      balance: 15_700,
      freeSpins: { remaining: 0, total: 10, totalWin: 11_700 },
    },
  });
  await game.confirmBanner();
  await game.expectSettlement({ balance: 15_700, bet: 100, win: 1_000 });
  const { mock } = await readSession(page);
  expect(mock.results).toHaveLength(16);
  expect(mock.bonus).toBeNull();
  expect(mock.balance).toBe(15_700);
});
