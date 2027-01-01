import { expect, test } from '../fixtures/game.fixture';

test('steps through the bet levels and disables the buttons at their limits', async ({
  game,
}) => {
  for (const bet of [200, 500]) {
    await game.increaseBet();
    await game.expectBet(bet);
  }
  expect(await game.isAvailable('increaseBet')).toBe(false);

  for (const bet of [200, 100, 50, 25]) {
    await game.decreaseBet();
    await game.expectBet(bet);
  }
  expect(await game.isAvailable('decreaseBet')).toBe(false);
  expect(await game.isAvailable('increaseBet')).toBe(true);
  expect((await game.getSnapshot()).controls.balance).toBe(1000);
});
