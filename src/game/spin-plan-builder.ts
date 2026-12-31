import type { ReelStop, SpinPlan } from '../slot/reels/spin-plan';
import type { SpinResult } from './api/spin-result';

const stopStaggerSeconds = 0.18;

export class SpinPlanBuilder {
  build(result: SpinResult): SpinPlan {
    let visibleScatters = 0;

    return result.reels.map((symbols, index): ReelStop => {
      const mode = visibleScatters === 2 ? 'anticipation' : 'normal';

      for (const symbol of symbols) {
        if (symbol === 'SCATTER') {
          visibleScatters++;
        }
      }

      return { symbols, mode, delaySeconds: index * stopStaggerSeconds };
    });
  }
}
