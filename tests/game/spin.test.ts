import { expect, it, vi } from 'vitest';
import { MemorySessionStorage } from '../../src/infrastructure/memory-session-storage';
import { MockSpinSession } from '../../src/infrastructure/mock/mock-spin-session';
import { stopDurationSeconds } from '../../src/slot/reels/reel-timing';
import type { SpinPlan } from '../../src/slot/reels/spin-plan';
import type { SessionStorage } from '../../src/game/api/session-storage';
import { SpinConnectionError, type SpinApi } from '../../src/game/api/spin-api';
import { GameMode, type SpinResult } from '../../src/game/api/spin-result';
import type { ClientSession } from '../../src/game/client-session';
import { ResultPresentation } from '../../src/game/result-presentation';
import {
  SpinButtonState,
  SpinController,
  type SpinFailure,
} from '../../src/game/spin-controller';
import { SpinPlanBuilder } from '../../src/game/spin-plan-builder';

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

function createRound(
  storage?: SessionStorage<ClientSession>,
  showError?: (failure: SpinFailure, error: unknown) => Promise<void>,
) {
  const spin = vi.fn<SpinApi['spin']>().mockResolvedValue(result);
  const builder = new SpinPlanBuilder();
  const view = {
    updateControls: vi.fn(),
    startSpin: vi.fn(),
    prepareStop: (response: SpinResult) => builder.build(response),
    stopSpin: vi
      .fn<(plan: SpinPlan, mode: 'animated' | 'instant') => Promise<void>>()
      .mockResolvedValue(undefined),
    accelerateStop: vi.fn(),
    cancelRolling: vi.fn(),
    presentResult: vi
      .fn<(result: SpinResult) => Promise<void>>()
      .mockResolvedValue(undefined),
    showError,
  };
  const controller = new SpinController({ spin }, view, 1_000, storage);
  return { controller, spin, view };
}

function createScenarioRound(
  storage?: SessionStorage<ClientSession>,
  session = new MockSpinSession(1_000),
) {
  const round = createRound(storage);
  round.spin.mockImplementation((request) =>
    Promise.resolve(session.settle(request)),
  );
  return round;
}

it('waits for Summary after the extended bonus and returns to idle without a paid spin', async () => {
  const storage = new MemorySessionStorage<ClientSession>();
  const { controller, spin, view } = createScenarioRound(storage);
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

  expect(storage.load()).toMatchObject({
    phase: 'Presenting',
    result: { freeSpins: { event: 'FINISH' } },
  });
  controller.confirmSummary();
  const reloaded = createRound(storage);
  await reloaded.controller.restore();
  expect(reloaded.controller.controls).toMatchObject({
    mode: GameMode.Base,
    balance: 15_700,
    freeSpins: null,
  });
  expect(reloaded.spin).not.toHaveBeenCalled();
  expect(reloaded.view.presentResult).not.toHaveBeenCalled();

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

it('sets the final symbols instantly after a failed stop without another request', async () => {
  const { controller, spin, view } = createRound();
  view.stopSpin.mockRejectedValueOnce(new Error('Stop failed'));

  await expect(controller.spin()).rejects.toThrow('Stop failed');
  expect(controller.controls.buttonState).toBe('retry');
  await controller.spin();

  expect(spin).toHaveBeenCalledTimes(1);
  expect(view.stopSpin).toHaveBeenCalledTimes(2);
  expect(view.stopSpin.mock.calls.map(([, mode]) => mode)).toEqual([
    'animated',
    'instant',
  ]);
  expect(view.startSpin).toHaveBeenCalledTimes(1);
  expect(controller.controls).toMatchObject({
    balance: 900,
    buttonState: 'ready',
  });
});

it('blocks input until Retry and preserves the request and Quick Stop', async () => {
  let retry!: () => void;
  const popup = new Promise<void>((resolve) => {
    retry = resolve;
  });
  const showError = vi.fn(() => popup);
  const storage = new MemorySessionStorage<ClientSession>();
  const { controller, spin, view } = createRound(storage, showError);
  const error = new SpinConnectionError('Offline');
  spin.mockRejectedValueOnce(error);
  const playing = controller.spin();
  const request = spin.mock.calls[0][0];
  await controller.spin();
  await vi.waitFor(() =>
    expect(showError).toHaveBeenCalledWith('request', error),
  );
  expect(storage.load()).toMatchObject({
    phase: 'Pending',
    request,
    quickStopRequested: true,
  });
  expect(controller.controls).toMatchObject({
    canPressSpin: false,
    canOpenPaytable: false,
    canIncreaseBet: false,
    canDecreaseBet: false,
  });
  controller.changeBet(1);
  await controller.spin();
  expect(spin).toHaveBeenCalledTimes(1);

  retry();
  await playing;
  expect(spin.mock.calls).toEqual([[request], [request]]);
  expect(view.accelerateStop).toHaveBeenCalledTimes(1);
  expect(view.presentResult).toHaveBeenCalledTimes(1);
});

it('offers HUD Retry if the error popup cannot open during recovery', async () => {
  const storage = new MemorySessionStorage<ClientSession>();
  const request = { requestId: result.requestId, bet: result.bet };
  storage.save({
    phase: 'Pending',
    request,
    quickStopRequested: true,
    lastResult: null,
  });
  const { controller, spin } = createRound(storage, () => {
    throw new Error('Cannot open popup');
  });
  spin.mockRejectedValueOnce(new SpinConnectionError('Offline'));

  await controller.restore();
  expect(controller.controls).toMatchObject({
    buttonState: SpinButtonState.Retry,
    canPressSpin: true,
    canIncreaseBet: false,
    canOpenPaytable: false,
  });
  expect(spin).toHaveBeenCalledTimes(1);

  await controller.spin();
  expect(spin.mock.calls).toEqual([[request], [request]]);
  expect(storage.load()).toMatchObject({ phase: 'Idle', lastResult: result });
});

it('retries a failed stop once from the HUD if the popup is destroyed', async () => {
  const { controller, spin, view } = createRound(undefined, () =>
    Promise.reject(new Error('Popup destroyed')),
  );
  view.stopSpin.mockRejectedValueOnce(new Error('Stop failed'));

  await controller.spin(10);
  expect(controller.controls).toMatchObject({
    buttonState: SpinButtonState.Retry,
    canPressSpin: true,
    autoSpinsRemaining: 0,
  });

  await Promise.all([controller.spin(), controller.spin()]);
  expect(spin).toHaveBeenCalledTimes(1);
  expect(view.stopSpin).toHaveBeenCalledTimes(2);
  expect(view.presentResult).toHaveBeenCalledTimes(1);
  expect(controller.controls.buttonState).toBe(SpinButtonState.Ready);
});

it('retries only the presentation and cancels paid Auto Spin', async () => {
  const showError = vi.fn(() => Promise.resolve());
  const { controller, spin, view } = createRound(undefined, showError);
  const error = new Error('Popup interrupted');
  view.presentResult.mockRejectedValueOnce(error);
  await controller.spin(10);

  expect(showError).toHaveBeenCalledExactlyOnceWith('presentation', error);
  expect(spin).toHaveBeenCalledTimes(1);
  expect(view.stopSpin).toHaveBeenCalledTimes(1);
  expect(view.presentResult.mock.calls.map(([value]) => value)).toEqual([
    result,
    result,
  ]);
  expect(controller.controls.autoSpinsRemaining).toBe(0);
});

it('restores a pending paid spin by ID without continuing Auto Spin', async () => {
  const storage = new MemorySessionStorage<ClientSession>();
  const first = createRound(storage);
  first.controller.changeBet(-1);
  const save = vi.spyOn(storage, 'save');
  const offline = new SpinConnectionError('Offline');
  first.spin.mockRejectedValueOnce(offline);
  const playing = first.controller.spin(10);
  const request = first.spin.mock.calls[0][0];
  expect(save).toHaveBeenCalledBefore(first.spin);
  expect(storage.load()).toMatchObject({ phase: 'Pending', request });
  await expect(playing).rejects.toBe(offline);

  const restored = createScenarioRound(storage);
  await restored.controller.restore();
  expect(restored.spin).toHaveBeenCalledExactlyOnceWith(request);
  expect(restored.view.startSpin).not.toHaveBeenCalled();
  expect(restored.view.stopSpin.mock.calls[0][1]).toBe('instant');
  expect(restored.controller.controls).toMatchObject({
    bet: 50,
    balance: 950,
    autoSpinsRemaining: 0,
    buttonState: SpinButtonState.Ready,
  });
});

it('keeps the normal win pending until its first highlight finishes', async () => {
  const storage = new MemorySessionStorage<ClientSession>();
  const game = createScenarioRound(storage);
  const effects = createResultView();
  const presentation = new ResultPresentation(effects);
  game.view.presentResult.mockImplementation((spin) =>
    presentation.present(spin),
  );
  await game.controller.spin();
  let finish!: () => void;
  const highlight = new Promise<void>((resolve) => {
    finish = resolve;
  });
  effects.highlightLines.mockReturnValueOnce(highlight);
  const playing = game.controller.spin();
  await vi.waitFor(() => expect(effects.highlightLines).toHaveBeenCalled());
  expect(storage.load()).toMatchObject({
    phase: 'Presenting',
    result: { win: 300 },
  });
  finish();
  await playing;
  game.controller.changeBet(1);

  const reloaded = createRound(storage);
  await reloaded.controller.restore();
  expect(reloaded.controller.controls).toMatchObject({
    balance: 1_100,
    win: 300,
    bet: 200,
  });
  expect(reloaded.view.stopSpin.mock.calls[0][1]).toBe('instant');
  expect(reloaded.view.presentResult).not.toHaveBeenCalled();
  expect(reloaded.spin).not.toHaveBeenCalled();
});

it('replays Mega Win before Retrigger and requests only the five remaining free spins', async () => {
  const storage = new MemorySessionStorage<ClientSession>();
  const session = new MockSpinSession(1_000);
  const first = createScenarioRound(storage, session);
  first.controller.changeBet(-1);
  const effects = createResultView();
  const presentation = new ResultPresentation(effects);
  first.view.presentResult.mockImplementation((spin) =>
    presentation.present(spin),
  );
  const interruption = new Error('Reload before Retrigger');
  effects.showFreeSpinsRetrigger.mockRejectedValueOnce(interruption);
  for (let i = 0; i < 5; i++) await first.controller.spin();
  await expect(first.controller.spin()).rejects.toBe(interruption);
  expect(storage.load()).toMatchObject({
    phase: 'Presenting',
    result: {
      winType: 'MEGA_WIN',
      freeSpins: { event: 'RETRIGGER', remaining: 5, totalWin: 4_500 },
    },
  });

  const restored = createScenarioRound(storage, session);
  const replay = createResultView();
  const presenter = new ResultPresentation(replay);
  restored.view.presentResult.mockImplementation((spin) =>
    presenter.present(spin),
  );
  await restored.controller.restore();

  expect(restored.view.stopSpin.mock.calls[0][1]).toBe('instant');
  expect(replay.highlightLines).toHaveBeenCalledBefore(replay.showWin);
  expect(replay.showWin).toHaveBeenCalledExactlyOnceWith('MEGA_WIN', 3_750);
  expect(replay.showWin).toHaveBeenCalledBefore(replay.highlightScatters);
  expect(replay.highlightScatters).toHaveBeenCalledBefore(
    replay.showFreeSpinsRetrigger,
  );
  expect(replay.showFreeSpinsRetrigger).toHaveBeenCalledExactlyOnceWith(5);
  expect(replay.showFreeSpinsRetrigger).toHaveBeenCalledBefore(restored.spin);
  expect(restored.spin).toHaveBeenCalledTimes(5);
  expect(replay.showFreeSpinsSummary).toHaveBeenCalledExactlyOnceWith(5_850);
  expect(restored.controller.controls).toMatchObject({
    balance: 8_350,
    bet: 50,
    mode: GameMode.Base,
  });
});
