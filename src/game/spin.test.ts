import { expect, it, vi } from 'vitest';
import { stopDurationSeconds } from '../slot/reels/reel-timing';
import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SpinApi } from './api/spin-api';
import { GameMode, type SpinResult } from './api/spin-result';
import { ResultPresentation } from './result-presentation';
import { SpinController } from './spin-controller';
import { SpinPlanBuilder } from './spin-plan-builder';

const result: SpinResult = {
  requestId: 'spin-1',
  mode: GameMode.Base,
  bet: 100,
  balance: 900,
  reels: [
    ['SCATTER', 'A', 'K'],
    ['J', 'SCATTER', 'Q'],
    ['A', 'K', 'J'],
    ['Q', '10', 'K'],
    ['J', 'A', 'Q'],
  ],
  win: 0,
  winType: 'NONE',
  winLines: [],
  freeSpins: null,
};

it.each(['BIG_WIN', 'MEGA_WIN', 'NORMAL'] as const)(
  'selects the popup by winType after highlighting lines for %s',
  async (winType) => {
    const showWin = vi.fn(() => Promise.resolve());
    const highlightLines = vi.fn(() => Promise.resolve());
    const presentation = new ResultPresentation({
      highlightLines,
      highlightScatters: () => Promise.resolve(),
      showWin,
      showFreeSpinsIntro: () => Promise.resolve(),
      showFreeSpinsRetrigger: () => Promise.resolve(),
      showFreeSpinsSummary: () => Promise.resolve(),
    });
    const line: SpinResult['winLines'][number] = {
      lineId: 1,
      paySymbol: 'A',
      positions: [
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      amount: 2500,
    };

    const done = presentation.present({
      ...result,
      winType,
      win: line.amount,
      winLines: [line],
    });
    expect(highlightLines).toHaveBeenCalledWith([line.positions]);
    expect(showWin).not.toHaveBeenCalled();
    await done;

    if (winType === 'NORMAL') {
      expect(showWin).not.toHaveBeenCalled();
    } else {
      expect(showWin).toHaveBeenCalledExactlyOnceWith(winType, line.amount);
    }
  },
);

it('anticipates after the first Scatter through the reel with the third', () => {
  const builder = new SpinPlanBuilder();
  const [first, second, third, , fifth] = result.reels;
  const plan = builder.build({
    ...result,
    reels: [first, second, third, ['Q', '10', 'SCATTER'], fifth],
    freeSpins: {
      event: 'TRIGGER',
      awarded: 5,
      remaining: 5,
      total: 5,
      totalWin: 0,
    },
  });

  expect(plan.map((stop) => stop.mode)).toEqual([
    'normal',
    'anticipation',
    'anticipation',
    'anticipation',
    'normal',
  ]);
  for (const index of [1, 2, 3]) {
    expect(plan[index].delaySeconds).toBeGreaterThan(
      plan[index - 1].delaySeconds + stopDurationSeconds,
    );
  }
});

function createRound() {
  const spin = vi.fn<SpinApi['spin']>().mockResolvedValue(result);
  const builder = new SpinPlanBuilder();
  const view = {
    updateControls: vi.fn(),
    startSpin: vi.fn(),
    prepareStop: (response: SpinResult) => builder.build(response),
    stopSpin: vi
      .fn<(plan: SpinPlan) => Promise<void>>()
      .mockResolvedValue(undefined),
    accelerateStop: vi.fn(),
    cancelRolling: vi.fn(),
    presentResult: vi
      .fn<(result: SpinResult) => Promise<void>>()
      .mockResolvedValue(undefined),
  };
  const controller = new SpinController({ spin }, view, 1_000);
  return { controller, spin, view };
}

it('queues an early Quick Stop once and locks the bet until completion', async () => {
  const { controller, spin, view } = createRound();
  const round = controller.spin();
  controller.changeBet(1);
  await controller.spin();
  await round;

  expect(spin).toHaveBeenCalledTimes(1);
  expect(view.stopSpin).toHaveBeenCalledBefore(view.accelerateStop);
  expect(view.accelerateStop).toHaveBeenCalledTimes(1);
  expect(controller.controls).toMatchObject({ bet: 100, buttonState: 'ready' });

  await controller.spin();
  expect(view.accelerateStop).toHaveBeenCalledTimes(1);
});

it('accelerates an active stop without starting another spin', async () => {
  const { controller, spin, view } = createRound();
  view.stopSpin.mockImplementationOnce(() => controller.spin());

  await controller.spin();

  expect(view.accelerateStop).toHaveBeenCalledTimes(1);
  expect(spin).toHaveBeenCalledTimes(1);
});

it('replays a failed presentation without another paid request', async () => {
  const { controller, spin, view } = createRound();
  view.stopSpin.mockRejectedValueOnce(new Error('Stop failed'));

  await expect(controller.spin()).rejects.toThrow('Stop failed');
  expect(controller.controls.buttonState).toBe('retry');
  await controller.spin();

  expect(spin).toHaveBeenCalledTimes(1);
  expect(view.stopSpin).toHaveBeenCalledTimes(2);
  expect(controller.controls).toMatchObject({
    balance: 900,
    buttonState: 'ready',
  });
});
