import type { Position, SpinResult } from './api/spin-result';

interface ResultView {
  highlightLines(lines: readonly (readonly Position[])[]): void;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  present(result: SpinResult): void {
    if (result.winLines.length) {
      this.view.highlightLines(result.winLines.map((line) => line.positions));
    }
  }
}
