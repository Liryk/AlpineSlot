import { expect, test } from '../fixtures/game.fixture';

test('blocks the HUD while the paytable is open and restores it on close', async ({
  game,
}) => {
  const spinPosition = await game.centerOf('spin');
  await game.openPaytable();
  expect(await game.isAvailable('spin')).toBe(false);

  // Click the original position to exercise the modal's actual input handling.
  await game.pressAt(spinPosition);
  expect(await game.getSnapshot()).toMatchObject({
    controls: { buttonState: 'ready', balance: 1000 },
    popup: { type: 'paytable', state: 'Active' },
  });

  await game.closePaytable();
  expect(await game.isAvailable('spin')).toBe(true);
  await game.increaseBet();
  await game.expectBet(200);
});
