import {
  Application,
  Assets,
  Container,
  Sprite,
  type Spritesheet,
  type Texture,
} from 'pixi.js';
import 'pixi.js/accessibility';
import { ViewStack } from './core/views/view-stack';
import { bindFullscreenButton } from './fullscreen-button';
import type { SpinApi } from './game/api/spin-api';
import { ErrorPopup } from './game/error-popup';
import {
  FreeSpinsIntroPopup,
  FreeSpinsRetriggerPopup,
  FreeSpinsSummaryPopup,
} from './game/free-spins-popups';
import { SlotHud } from './game/hud/slot-hud';
import { PaytablePopup } from './game/paytable-popup';
import { createReelFrame } from './game/reel-frame';
import { ResultPresentation } from './game/result-presentation';
import { SpinController } from './game/spin-controller';
import { SpinPlanBuilder } from './game/spin-plan-builder';
import { SymbolTextures } from './game/symbol-textures';
import { WinPopup } from './game/win-popup';
import {
  clientSessionStorage,
  mockSessionStorage,
} from './infrastructure/browser-session-storage';
import { MockSpinApi } from './infrastructure/mock/mock-spin-api';
import { RetrySpinApi } from './infrastructure/retry-spin-api';
import initialReels from './game/initial-reels.json';
import { ReelGrid } from './slot/reels/reel-grid';

const initialBalance = 1_000;
const slotWidth = 792;
const reelAreaHeight = 492;
const host = document.querySelector<HTMLElement>('#app');

async function start(): Promise<void> {
  if (!host) {
    throw new Error('PixiJS mount point is missing.');
  }

  const mockApi = new MockSpinApi(initialBalance, mockSessionStorage);
  const app = new Application();
  await app.init({
    autoStart: false,
    autoDensity: true,
    resolution: Math.min(Math.max(window.devicePixelRatio, 1), 2),
    background: '#151923',
    resizeTo: host,
  });

  const planBuilder = new SpinPlanBuilder();
  const assets = `${import.meta.env.BASE_URL}assets`;
  const popupAssets = `${assets}/popups`;
  const hudAssets = `${assets}/hud`;
  const [
    symbolSheet,
    paytable,
    bigWin,
    megaWin,
    freeSpinsBanner,
    alpineTexture,
    hudSheet,
    hudControls,
  ] = await Promise.all([
    Assets.load<Spritesheet>(`${assets}/atlases/symbols.json`),
    Assets.load<Texture>(`${popupAssets}/paytable.png`),
    Assets.load<Texture>(`${popupAssets}/big-win.png`),
    Assets.load<Texture>(`${popupAssets}/mega-win.png`),
    Assets.load<Texture>(`${popupAssets}/free-spins.png`),
    Assets.load<Texture>(`${assets}/backgrounds/alpine-dawn.jpg`),
    Assets.load<Spritesheet>(`${hudAssets}/alpine-panel.json`),
    Assets.load<Spritesheet>(`${hudAssets}/alpine-controls.json`),
  ]);
  const backdrop = new Sprite(alpineTexture);
  backdrop.anchor.set(0.5, 0);
  backdrop.eventMode = 'none';

  const symbols = new SymbolTextures(symbolSheet.textures);
  const textures = initialReels.reels.map((reel) => symbols.resolve(reel));
  const grid = new ReelGrid(textures, symbols.rollingTextures);
  const panelTexture = hudSheet.textures['alpine-panel'];
  const hud = new SlotHud(panelTexture, {
    infoButton: hudControls.textures['info-button'],
    betButton: hudControls.textures['bet-button'],
    betDisplay: hudControls.textures['bet-display'],
    winDisplay: hudControls.textures['win-balance-display'],
    spinButton: hudControls.textures['spin-button'],
  });
  const scene = new Container();
  const viewStack = new ViewStack(scene, (paused) => {
    grid.setWinHighlightPaused(paused);
    hud.setWinCounterPaused(paused);
  });
  const winBanners = { BIG_WIN: bigWin, MEGA_WIN: megaWin };
  const presentation = new ResultPresentation({
    highlightLines: (lines) => grid.highlightLines(lines),
    highlightScatters: (cells) => grid.pulseSymbols(cells),
    showWin: (type, amount) =>
      viewStack.show(new WinPopup(winBanners[type], amount)),
    showFreeSpinsIntro: (awarded) =>
      viewStack.show(new FreeSpinsIntroPopup(freeSpinsBanner, awarded)),
    showFreeSpinsRetrigger: (awarded) =>
      viewStack.show(new FreeSpinsRetriggerPopup(freeSpinsBanner, awarded)),
    showFreeSpinsSummary: (totalWin) =>
      viewStack.show(new FreeSpinsSummaryPopup(freeSpinsBanner, totalWin), () =>
        controller.confirmSummary(),
      ),
  });

  grid.fit(slotWidth, reelAreaHeight);
  const reelFrame = createReelFrame(grid.width, grid.height);
  reelFrame.position.copyFrom(grid.position);
  const reels = new Container();
  reels.addChild(reelFrame, grid);
  scene.addChild(reels, hud);
  app.stage.addChild(backdrop, scene, viewStack);
  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  app.stage.on('pointertap', () => hud.closeAutoSpinMenu());

  const slotHeight = reelAreaHeight + panelTexture.height;
  const fitScene = (width: number, height: number): void => {
    if (width <= 0 || height <= 0) return;

    backdrop.scale.set(
      Math.max(width / alpineTexture.width, height / alpineTexture.height),
    );
    backdrop.x = width / 2;

    const sceneScale = Math.min(width / slotWidth, height / slotHeight);
    hud.fit(width, height, sceneScale);

    const reelScale = Math.min(width / slotWidth, hud.y / reelAreaHeight);
    reels.scale.set(reelScale);
    reels.position.set(
      (width - slotWidth * reelScale) / 2,
      (hud.y - reelAreaHeight * reelScale) / 2,
    );
    viewStack.resize(width, height, sceneScale);
  };

  app.renderer.on('resize', fitScene);
  bindFullscreenButton(host, () => app.queueResize());
  fitScene(app.screen.width, app.screen.height);
  app.canvas.addEventListener('contextmenu', (event) => {
    if (event.pointerType === 'touch') event.preventDefault();
  });

  let transport: SpinApi = mockApi;
  if (import.meta.env.DEV) {
    const { withSpinFaults } = await import('./dev/spin-faults');
    transport = withSpinFaults(
      mockApi,
      hud.balanceField,
      viewStack,
      () => controller.controls.canOpenPaytable,
    );
  }

  const controller = new SpinController<Texture>(
    new RetrySpinApi(transport),
    {
      updateControls(controls) {
        hud.updateControls(controls);
        if (!controls.isRestoring && !app.canvas.isConnected) {
          host.querySelector('.loading')?.remove();
          host.prepend(app.canvas);
          app.render();
          app.start();
        }
      },
      startSpin: () => grid.startSpin(),
      prepareStop(result) {
        const plan = planBuilder.build(result);
        return plan.map((stop) => ({
          ...stop,
          symbols: symbols.resolve(stop.symbols),
        }));
      },
      stopSpin: (plan, mode) => grid.stopSpin(plan, mode),
      accelerateStop: () => grid.accelerateStop(),
      cancelRolling: () => grid.cancelRolling(),
      presentResult: (result) => presentation.present(result),
      showError(failure, error) {
        console.error('Spin failed.', error);
        return viewStack.show(new ErrorPopup(failure));
      },
    },
    mockApi.balance,
    clientSessionStorage,
  );

  hud.bindControls(
    (count) => {
      void controller.spin(count).catch((error: unknown) => {
        console.error('Spin failed.', error);
      });
    },
    (direction) => controller.changeBet(direction),
    () => {
      void viewStack
        .show(new PaytablePopup(paytable))
        .catch((error: unknown) => {
          console.error('Failed to show paytable.', error);
        });
    },
  );
  await controller.restore();
}

void start().catch((error: unknown) => {
  console.error('Failed to start Slot Demo.', error);
  if (host) {
    host.textContent = 'The demo could not start.';
  }
});
