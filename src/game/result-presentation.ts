import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightLines(lines: readonly (readonly Position[])[]): Promise<void>;
  showWin(type: 'BIG_WIN' | 'MEGA_WIN', amount: number): Promise<void>;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult): Promise<void> {
    const { winLines, winType, win } = result;
    const firstHighlight = winLines.length
      ? this.view.highlightLines(winLines.map((line) => line.positions))
      : undefined;

    if (winType === 'BIG_WIN' || winType === 'MEGA_WIN') {
      await firstHighlight;
      await this.view.showWin(winType, win);
    }
  }
}
