import { expect, test } from '../fixtures/game.fixture';
import { readSession } from '../fixtures/session';

test('holding SPIN shows all series lengths and tapping again dismisses without a bet', async ({
  game,
}) => {
  const before = await game.getSnapshot();
  await game.openAutoSpinMenu();
  for (const autoSpin of [10, 25, 50, 100] as const) {
    expect(await game.isAvailable({ autoSpin })).toBe(true);
  }

  await game.spin();
  expect(await game.isAvailable({ autoSpin: 10 })).toBe(false);
  expect(await game.getSnapshot()).toEqual(before);
});

test('advances automatically and stops after the current spin', async ({
  game,
  page,
}) => {
  await game.startAutoSpin(10);
  await game.expectAutoSpinsRemaining(9);
  await game.spin();

  await game.expectSettlement({ balance: 1_100, bet: 100, win: 300 });
  expect((await game.getSnapshot()).controls.autoSpinsRemaining).toBe(0);
  expect((await readSession(page)).mock.results).toHaveLength(2);
});

test('retry settles only the interrupted spin without resuming the series', async ({
  game,
  page,
}) => {
  await game.setNextSpinFault('dropAllReplies');
  await game.startAutoSpin(25);
  expect(await game.waitForPopup('error')).toMatchObject({
    controls: { buttonState: 'retry', autoSpinsRemaining: 0 },
  });

  await game.retry();
  await game.expectSettlement({ balance: 900, bet: 100, win: 0 });
  expect((await readSession(page)).mock.results).toHaveLength(1);
});
