import { expect, test } from '../fixtures/game.fixture';
import type { SlotPage } from '../pages/slot.page';

// These scenarios play through the real reel, win and bonus animations.
test.describe.configure({ timeout: 150_000 });

async function playToBonus(game: SlotPage, bet: 50 | 100) {
  if (bet === 50) await game.decreaseBet();
  await game.expectBet(bet);

  // Wins are expressed as multiples of the selected bet.
  const paidWins = [0, 3, 5, 0, 25];
  let balance = 1_000;
  for (const [index, multiplier] of paidWins.entries()) {
    await test.step(`Paid spin ${index + 1}`, async () => {
      await game.spin();
      if (index === 4) await game.waitForPopup('big-win');
      const win = bet * multiplier;
      balance += win - bet;
      await game.expectSettlement({ balance, bet, win });
    });
  }

  await test.step('Paid spin 6 awards five free spins', async () => {
    await game.spin();
    expect(await game.waitForPopup('free-spins-intro')).toMatchObject({
      controls: {
        balance: balance - bet + 3 * bet,
        bet,
        win: 3 * bet,
        canPressSpin: false,
      },
      popup: { title: '5 free spins awarded. Continue' },
    });
    await game.confirmBanner();
  });
}

test('plays all 16 spins with six bets and a single bonus payout', async ({
  game,
}) => {
  await playToBonus(game, 100);

  // Check each settled counter before the next automatic result replaces it.
  const totals = [200, 200, 1200, 1500, 9000, 9300, 9700, 10200, 10700, 11700];
  for (const [index, totalWin] of totals.entries()) {
    const spin = index + 1;
    const total = spin < 5 ? 5 : 10;
    await test.step(`Free spin ${spin}`, async () => {
      await expect
        .poll(async () => (await game.getSnapshot()).controls, {
          timeout: 15_000,
          intervals: [150, 250],
        })
        .toMatchObject({
          mode: 'FREE_SPINS',
          bet: 100,
          balance: spin === 10 ? 15_700 : 4_000,
          canIncreaseBet: false,
          canDecreaseBet: false,
          freeSpins: { totalWin, total, remaining: total - spin },
        });
      if (spin === 5) {
        await game.waitForPopup('mega-win');
        await game.waitForPopup('free-spins-retrigger');
      }
    });
  }

  await game.waitForPopup('free-spins-summary');
  expect(await game.isAvailable('spin')).toBe(false);
  await game.confirmBanner();
  await game.expectSettlement({ balance: 15_700, bet: 100, win: 1_000 });
  expect((await game.getSnapshot()).controls).toMatchObject({
    mode: 'BASE',
    freeSpins: null,
    canIncreaseBet: true,
    canDecreaseBet: true,
  });
  expect(await game.isAvailable('spin')).toBe(true);
});

test('keeps the entry bet through Mega Win, retrigger and summary', async ({
  game,
}) => {
  await playToBonus(game, 50);

  expect(await game.waitForPopup('mega-win', 45_000)).toMatchObject({
    controls: { mode: 'FREE_SPINS', balance: 2_500, bet: 50, win: 3_750 },
    popup: { title: 'Won 3,750 credits. Continue' },
  });

  expect(await game.waitForPopup('free-spins-retrigger')).toMatchObject({
    controls: {
      balance: 2_500,
      bet: 50,
      freeSpins: {
        event: 'RETRIGGER',
        awarded: 5,
        remaining: 5,
        total: 10,
        totalWin: 4_500,
      },
    },
    popup: { title: '5 additional free spins. Continue' },
  });

  // Let the retrigger dismiss itself. The summary requires explicit confirmation.
  expect(await game.waitForPopup('free-spins-summary', 45_000)).toMatchObject({
    controls: {
      balance: 8_350,
      bet: 50,
      canPressSpin: false,
      freeSpins: { event: 'FINISH', remaining: 0, totalWin: 5_850 },
    },
    popup: {
      title: 'Free spins complete. You won 5,850 credits in total. Continue',
    },
  });
  await game.confirmBanner();
  await game.expectSettlement({ balance: 8_350, bet: 50, win: 500 });
});
