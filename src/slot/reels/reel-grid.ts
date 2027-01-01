import { Container, type DestroyOptions, type Texture } from 'pixi.js';
import { Reel, symbolGap, symbolSize } from './reel';
import type { SpinPlan } from './spin-plan';
import { WinHighlight } from './win-highlight';

const viewportPadding = 24;
export type Cell = readonly [reel: number, row: number];

export class ReelGrid extends Container {
  private readonly reels: Reel[];
  private readonly winHighlight = new WinHighlight();
  private rollingOffset = 0;
  private quickStopping = false;

  constructor(
    reels: readonly (readonly Texture[])[],
    private readonly rollingTextures: readonly Texture[],
  ) {
    super();

    const step = symbolSize + symbolGap;

    this.reels = reels.map((textures, index) => {
      const reel = new Reel(textures, rollingTextures);
      reel.x = index * step;
      return reel;
    });

    this.addChild(...this.reels);
  }

  override destroy(options?: DestroyOptions): void {
    if (this.destroyed) return;
    this.winHighlight.destroy();
    super.destroy(options === true ? true : { ...options, children: true });
  }

  startSpin(): void {
    this.quickStopping = false;
    this.winHighlight.stop();
    const count = this.rollingTextures.length;
    const stride = count / this.reels.length;

    for (const [index, reel] of this.reels.entries()) {
      const offset = Math.floor(index * stride);
      reel.start((this.rollingOffset + offset) % count);
    }

    this.rollingOffset = (this.rollingOffset + 1) % count;
  }

  async stopSpin(
    plan: SpinPlan<Texture>,
    mode: 'animated' | 'instant' = 'animated',
  ): Promise<void> {
    if (mode === 'instant') {
      this.winHighlight.stop();
      for (const [index, reel] of this.reels.entries()) {
        reel.cancelRolling(plan[index].symbols);
      }
      return;
    }

    await Promise.all(
      this.reels.map(async (reel, index) => {
        const stop = plan[index];
        await reel.stop(stop.symbols, stop.delaySeconds);

        if (!this.quickStopping && plan[index + 1]?.mode === 'anticipation') {
          this.reels[index + 1].showAnticipation();
        }
      }),
    );
  }

  accelerateStop(): void {
    this.quickStopping = true;
    for (const reel of this.reels) {
      reel.accelerateStop();
    }
  }

  cancelRolling(): void {
    if (this.destroyed) return;
    this.winHighlight.stop();
    for (const reel of this.reels) {
      reel.cancelRolling();
    }
  }

  setWinHighlightPaused(paused: boolean): void {
    this.winHighlight.setPaused(paused);
  }

  highlightLines(lines: readonly (readonly Cell[])[]): Promise<void> {
    const symbols = this.reels.map((reel) => reel.visibleSymbols);
    const winners = lines.map((line) =>
      line.map(([reel, row]) => symbols[reel][row]),
    );
    return this.winHighlight.play(winners);
  }

  pulseSymbols(cells: readonly Cell[]): Promise<void> {
    const symbols = this.reels.map((reel) => reel.visibleSymbols);
    const targets = cells.map(([reel, row]) => symbols[reel][row]);
    const background = symbols
      .flat()
      .filter((symbol) => !targets.includes(symbol));
    return this.winHighlight.pulse(targets, background);
  }

  fit(viewportWidth: number, viewportHeight: number): void {
    const { width, height } = this.getLocalBounds();
    const availableWidth = Math.max(0, viewportWidth - viewportPadding * 2);
    const availableHeight = Math.max(0, viewportHeight - viewportPadding * 2);
    const scale = Math.min(availableWidth / width, availableHeight / height);

    this.scale.set(scale);
    this.position.set(
      (viewportWidth - width * scale) / 2,
      (viewportHeight - height * scale) / 2,
    );
  }
}
