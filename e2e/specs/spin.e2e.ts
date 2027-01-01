import { expect, test } from '../fixtures/game.fixture';
import { readSession } from '../fixtures/session';

test('settles a losing spin and credits the next win', async ({ game }) => {
  await game.spin();
  await game.expectSettlement({ balance: 900, win: 0 });

  await game.spin();
  await game.expectSettlement({ balance: 1100, win: 300 });
});

test.describe('quick stop', () => {
  test.beforeEach(async ({ page }) => {
    // Install before the game fixture opens the page, with room to pause after loading.
    await page.clock.install({ time: Date.now() - 60_000 });
  });

  test('locks the controls and settles a single paid spin', async ({
    game,
    page,
  }) => {
    await game.increaseBet();
    await game.expectBet(200);

    // Keep the mock reply pending while Playwright delivers both inputs.
    await page.clock.pauseAt(Date.now());
    try {
      await game.spin();
      await game.quickStop();
      await expect
        .poll(async () => (await game.getSnapshot()).controls)
        .toMatchObject({
          buttonState: 'stopping',
          canPressSpin: false,
          canIncreaseBet: false,
          canDecreaseBet: false,
          canOpenPaytable: false,
        });
    } finally {
      await page.clock.resume();
    }

    await game.expectSettlement({ balance: 800, bet: 200, win: 0 });
    expect((await readSession(page)).mock.results).toHaveLength(1);
    expect(await game.isAvailable('spin')).toBe(true);
  });
});
