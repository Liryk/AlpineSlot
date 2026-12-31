import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightLines(lines: readonly (readonly Position[])[]): Promise<void>;
  showWin(type: 'BIG_WIN' | 'MEGA_WIN', amount: number): Promise<void>;
  showFreeSpinsIntro(awarded: number): Promise<void>;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult): Promise<void> {
    const { winLines, winType, win, freeSpins } = result;
    const firstHighlight = winLines.length
      ? this.view.highlightLines(winLines.map((line) => line.positions))
      : undefined;

    const showWin = winType === 'BIG_WIN' || winType === 'MEGA_WIN';
    const showIntro = freeSpins?.event === 'TRIGGER';
    // An automatic spin would interrupt the first highlight on the reels.
    if (showWin || freeSpins) {
      await firstHighlight;
    }
    if (showWin) {
      await this.view.showWin(winType, win);
    }
    if (showIntro) {
      await this.view.showFreeSpinsIntro(freeSpins.awarded);
    }
  }
}
