import { expect, it, vi } from 'vitest';
import { MockSpinSession } from '../infrastructure/mock/mock-spin-session';
import { stopDurationSeconds } from '../slot/reels/reel-timing';
import type { SpinPlan } from '../slot/reels/spin-plan';
import type { SpinApi } from './api/spin-api';
import { GameMode, type SpinResult } from './api/spin-result';
import { ResultPresentation } from './result-presentation';
import { SpinButtonState, SpinController } from './spin-controller';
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

function createResultView() {
  return {
    highlightLines: vi.fn(() => Promise.resolve()),
    highlightScatters: vi.fn(() => Promise.resolve()),
    showWin: vi.fn(() => Promise.resolve()),
    showFreeSpinsIntro: vi.fn(() => Promise.resolve()),
    showFreeSpinsRetrigger: vi.fn(() => Promise.resolve()),
    showFreeSpinsSummary: vi.fn(() => Promise.resolve()),
  };
}

it.each(['BIG_WIN', 'MEGA_WIN', 'NORMAL'] as const)(
  'selects the popup by winType after highlighting lines for %s',
  async (winType) => {
    const resultView = createResultView();
    const { showWin, highlightLines } = resultView;
    const presentation = new ResultPresentation(resultView);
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

function createScenarioRound() {
  const round = createRound();
  const session = new MockSpinSession(1_000);
  round.spin.mockImplementation((request) =>
    Promise.resolve(session.settle(request)),
  );
  return round;
}

it('waits for Summary after the extended bonus and returns to idle without a paid spin', async () => {
  const { controller, spin, view } = createScenarioRound();
  const resultView = createResultView();
  let closeSummary!: () => void;
  const summary = new Promise<void>((resolve) => {
    closeSummary = resolve;
  });
  resultView.showFreeSpinsSummary.mockReturnValue(summary);
  const presentation = new ResultPresentation(resultView);
  view.presentResult.mockImplementation((spinResult) =>
    presentation.present(spinResult),
  );

  for (let i = 0; i < 5; i++) await controller.spin();
  const bonus = controller.spin();
  await vi.waitFor(() =>
    expect(resultView.showFreeSpinsSummary).toHaveBeenCalledExactlyOnceWith(
      11_700,
    ),
  );
  expect(resultView.showFreeSpinsIntro).toHaveBeenCalledExactlyOnceWith(5);
  expect(resultView.showFreeSpinsRetrigger).toHaveBeenCalledExactlyOnceWith(5);
  expect(controller.controls).toMatchObject({
    mode: GameMode.FreeSpins,
    canPressSpin: false,
  });

  closeSummary();
  await bonus;
  expect(spin).toHaveBeenCalledTimes(16);
  expect(controller.controls).toMatchObject({
    mode: GameMode.Base,
    freeSpins: null,
    buttonState: SpinButtonState.Ready,
  });
});

it('counts only paid spins in Auto Spin and resumes after the bonus', async () => {
  const { controller, spin, view } = createScenarioRound();
  await controller.spin(10);
  const modes = view.presentResult.mock.calls.map(([round]) => round.mode);
  expect(modes.filter((mode) => mode === GameMode.Base)).toHaveLength(10);
  expect(modes.filter((mode) => mode === GameMode.FreeSpins)).toHaveLength(10);
  expect(
    new Set(spin.mock.calls.map(([request]) => request.requestId)).size,
  ).toBe(20);
  expect(controller.controls.autoSpinsRemaining).toBe(0);
});

it('stops Auto Spin without sending another paid request', async () => {
  const { controller, spin } = createRound();
  const series = controller.spin(25);
  expect(controller.controls.buttonState).toBe(SpinButtonState.AutoSpin);
  await controller.spin();
  await series;
  expect(spin).toHaveBeenCalledTimes(1);
  expect(controller.controls).toMatchObject({
    autoSpinsRemaining: 0,
    buttonState: SpinButtonState.Ready,
  });
});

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
