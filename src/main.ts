import { Application, Assets, Container, type Texture } from 'pixi.js';
import 'pixi.js/accessibility';
import { SlotHud } from './game/hud/slot-hud';
import { SpinController } from './game/spin-controller';
import { SpinPlanBuilder } from './game/spin-plan-builder';
import { MockSpinApi } from './infrastructure/mock/mock-spin-api';
import initialReels from './game/initial-reels.json';
import { ReelGrid } from './slot/reels/reel-grid';
import './style.css';

const initialBalance = 1_000;
const slotWidth = 792;
const reelAreaHeight = 492;
const bottomPadding = 24;
const host = document.querySelector<HTMLElement>('#app');

async function loadSymbols(symbols: readonly string[]): Promise<Texture[]> {
  return Promise.all(
    symbols.map((id) =>
      Assets.load<Texture>(
        `${import.meta.env.BASE_URL}assets/symbols/${id}.png`,
      ),
    ),
  );
}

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
  const textures = await Promise.all(initialReels.reels.map(loadSymbols));
  const grid = new ReelGrid(textures);
  const hud = new SlotHud();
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

  const controller = new SpinController(
    new MockSpinApi(initialBalance),
    {
      updateControls: (controls) => hud.updateControls(controls),
      startSpin: () => grid.startSpin(),
      async present(result) {
        const plan = planBuilder.build(result);
        const stops = await Promise.all(
          plan.map(async (stop) => ({
            ...stop,
            symbols: await loadSymbols(stop.symbols),
          })),
        );
        await grid.stopSpin(stops);
      },
    },
    initialBalance,
  );

  hud.updateControls(controller.controls);
  hud.bindControls(
    () => {
      void controller.spin().catch((error: unknown) => {
        grid.cancelRolling();
        console.error('Spin failed.', error);
        hud.showSpinFailure();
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
