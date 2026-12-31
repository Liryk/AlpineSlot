import type { SpinResult } from './api/spin-result';

interface ResultView {
  highlightWin(): Promise<void>;
}

export class ResultPresentation {
  constructor(private readonly view: ResultView) {}

  async present(result: SpinResult): Promise<void> {
    if (result.win > 0) {
      await this.view.highlightWin();
    }
  }
}
