import { Container, type Texture } from 'pixi.js';
import { Reel, symbolGap, symbolSize } from './reel';
import type { SpinPlan } from './spin-plan';
import { WinHighlight } from './win-highlight';

const viewportPadding = 24;
type Cell = readonly [reel: number, row: number];

export class ReelGrid extends Container {
  private readonly reels: Reel[];
  private readonly winHighlight = new WinHighlight();
  private rollingOffset = 0;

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
    this.once('destroyed', () => this.winHighlight.stop());
  }

  startSpin(): void {
    this.winHighlight.stop();
    const count = this.rollingTextures.length;
    const stride = count / this.reels.length;

    for (const [index, reel] of this.reels.entries()) {
      const offset = Math.floor(index * stride);
      reel.start((this.rollingOffset + offset) % count);
    }

    this.rollingOffset = (this.rollingOffset + 1) % count;
  }

  async stopSpin(plan: SpinPlan<Texture>): Promise<void> {
    await Promise.all(
      this.reels.map(async (reel, index) => {
        const stop = plan[index];
        await reel.stop(stop.symbols, stop.delaySeconds);

        if (plan[index + 1]?.mode === 'anticipation') {
          this.reels[index + 1].showAnticipation();
        }
      }),
    );
  }

  accelerateStop(): void {
    for (const reel of this.reels) {
      reel.accelerateStop();
    }
  }

  cancelRolling(): void {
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
