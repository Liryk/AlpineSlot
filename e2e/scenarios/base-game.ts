import { expect, test } from '../fixtures/game.fixture';
import type { SlotPage } from '../pages/slot.page';

export async function playToBigWin(game: SlotPage, bet: 50 | 100) {
  if (bet === 50) await game.decreaseBet();
  await game.expectBet(bet);

  const multipliers = [0, 3, 5, 0];
  let balance = 1_000;
  for (const [index, multiplier] of multipliers.entries()) {
    await test.step(`Paid spin ${index + 1}`, async () => {
      await game.spin();
      const win = bet * multiplier;
      balance += win - bet;
      await game.expectSettlement({ balance, bet, win });
    });
  }

  return test.step('Paid spin 5 shows Big Win', async () => {
    await game.spin();
    return game.waitForPopup('big-win');
  });
}

export async function playToBonus(game: SlotPage, bet: 50 | 100) {
  await playToBigWin(game, bet);
  const balance = bet === 100 ? 3_800 : 2_400;
  await game.expectSettlement({ balance, bet, win: 25 * bet });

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
