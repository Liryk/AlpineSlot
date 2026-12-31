import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightLines(lines: readonly (readonly Position[])[]): Promise<void>;
  highlightWin(): Promise<void>;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult): Promise<void> {
    if (result.winLines.length) {
      await this.view.highlightLines(
        result.winLines.map((line) => line.positions),
      );
    }

    if (result.win > 0) {
      await this.view.highlightWin();
    }
  }
}
