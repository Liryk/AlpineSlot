import { Application, Container, type Texture } from 'pixi.js';
import 'pixi.js/accessibility';
import { SlotHud } from './game/hud/slot-hud';
import { ResultPresentation } from './game/result-presentation';
import { SpinController } from './game/spin-controller';
import { SpinPlanBuilder } from './game/spin-plan-builder';
import { SymbolTextures } from './game/symbol-textures';
import { MockSpinApi } from './infrastructure/mock/mock-spin-api';
import initialReels from './game/initial-reels.json';
import { ReelGrid } from './slot/reels/reel-grid';
import './style.css';

const initialBalance = 1_000;
const slotWidth = 792;
const reelAreaHeight = 492;
const bottomPadding = 24;
const host = document.querySelector<HTMLElement>('#app');

async function start(): Promise<void> {
  if (!host) {
    throw new Error('PixiJS mount point is missing.');
  }

  const app = new Application();
  await app.init({
    background: '#151923',
    resizeTo: host,
  });

  const planBuilder = new SpinPlanBuilder();
  const symbols = await SymbolTextures.load();
  const textures = initialReels.reels.map((reel) => symbols.resolve(reel));
  const grid = new ReelGrid(textures, symbols.rollingTextures);
  const hud = new SlotHud();
  const presentation = new ResultPresentation({
    highlightSymbols: (positions) => grid.highlightSymbols(positions),
    highlightWin: () => hud.highlightWin(),
  });
  const scene = new Container();

  grid.fit(slotWidth, reelAreaHeight);
  hud.position.set((slotWidth - hud.width) / 2, reelAreaHeight);
  scene.addChild(grid, hud);
  app.stage.addChild(scene);

  const slotHeight = reelAreaHeight + hud.height + bottomPadding;
  const fitScene = (width: number, height: number): void => {
    const scale = Math.min(width / slotWidth, height / slotHeight);
    scene.scale.set(scale);
    scene.position.set(
      (width - slotWidth * scale) / 2,
      (height - slotHeight * scale) / 2,
    );
  };

  app.renderer.on('resize', fitScene);
  fitScene(app.screen.width, app.screen.height);
  host.append(app.canvas);

  const controller = new SpinController<Texture>(
    new MockSpinApi(initialBalance),
    {
      updateControls: (controls) => hud.updateControls(controls),
      startSpin: () => grid.startSpin(),
      prepareStop(result) {
        const plan = planBuilder.build(result);
        return plan.map((stop) => ({
          ...stop,
          symbols: symbols.resolve(stop.symbols),
        }));
      },
      stopSpin: (plan) => grid.stopSpin(plan),
      accelerateStop: () => grid.accelerateStop(),
      cancelRolling: () => grid.cancelRolling(),
      presentResult: (result) => presentation.present(result),
    },
    initialBalance,
  );

  hud.updateControls(controller.controls);
  hud.bindControls(
    () => {
      void controller.spin().catch((error: unknown) => {
        console.error('Spin failed.', error);
      });
    },
    (direction) => controller.changeBet(direction),
  );
}

void start().catch((error: unknown) => {
  console.error('Failed to start Slot Demo.', error);
  if (host) {
    host.textContent = 'The demo could not start.';
  }
});
