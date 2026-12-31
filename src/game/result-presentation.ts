import type { Cell } from '../slot/reels/reel-grid';
import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightLines(lines: readonly (readonly Position[])[]): Promise<void>;
  highlightScatters(cells: readonly Cell[]): Promise<void>;
  showWin(type: 'BIG_WIN' | 'MEGA_WIN', amount: number): Promise<void>;
  showFreeSpinsIntro(awarded: number): Promise<void>;
  showFreeSpinsRetrigger(awarded: number): Promise<void>;
  showFreeSpinsSummary(totalWin: number): Promise<void>;
}

function scatterCells(reels: SpinResult['reels']): Cell[] {
  const cells: Cell[] = [];
  for (const [reel, symbols] of reels.entries()) {
    for (const [row, symbol] of symbols.entries()) {
      if (symbol === 'SCATTER') cells.push([reel, row]);
    }
  }
  return cells;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult, autoSpin = false): Promise<void> {
    const { winLines, winType, win, freeSpins } = result;
    const firstHighlight = winLines.length
      ? this.view.highlightLines(winLines.map((line) => line.positions))
      : undefined;

    const showWin = winType === 'BIG_WIN' || winType === 'MEGA_WIN';
    // An automatic spin would interrupt the first highlight on the reels.
    if (showWin || freeSpins || autoSpin) {
      await firstHighlight;
    }
    if (showWin) {
      await this.view.showWin(winType, win);
    }
    if (freeSpins?.event === 'TRIGGER' || freeSpins?.event === 'RETRIGGER') {
      await this.view.highlightScatters(scatterCells(result.reels));
      if (freeSpins.event === 'TRIGGER') {
        await this.view.showFreeSpinsIntro(freeSpins.awarded);
      } else {
        await this.view.showFreeSpinsRetrigger(freeSpins.awarded);
      }
    } else if (freeSpins?.event === 'FINISH') {
      await this.view.showFreeSpinsSummary(freeSpins.totalWin);
    }
  }
}
