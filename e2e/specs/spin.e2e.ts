import { expect, test } from '../fixtures/game.fixture';

test('settles a losing spin and credits the next win', async ({ game }) => {
  await game.spin();
  await game.expectSettlement({ balance: 900, win: 0 });

  await game.spin();
  await game.expectSettlement({ balance: 1100, win: 300 });
});

test('quick stop locks the controls and settles a single paid spin', async ({
  game,
}) => {
  await game.increaseBet();
  await game.spin();
  await game.quickStop();

  expect((await game.getSnapshot()).controls).toMatchObject({
    buttonState: 'stopping',
    canPressSpin: false,
    canIncreaseBet: false,
    canDecreaseBet: false,
    canOpenPaytable: false,
  });

  await game.expectSettlement({ balance: 800, bet: 200, win: 0 });
  expect(await game.isAvailable('spin')).toBe(true);
});
