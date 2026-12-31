import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightSymbols(positions: readonly Position[]): Promise<void>;
  highlightWin(): Promise<void>;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult): Promise<void> {
    const positions = result.winLines.flatMap((line) => line.positions);
    if (positions.length > 0) {
      await this.view.highlightSymbols(positions);
    }

    if (result.win > 0) {
      await this.view.highlightWin();
    }
  }
}
