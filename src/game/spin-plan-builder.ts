import { stopDurationSeconds } from '../slot/reels/reel-timing';
import type { ReelStop, SpinPlan } from '../slot/reels/spin-plan';
import type { SpinResult } from './api/spin-result';

const stopStaggerSeconds = 0.18;
const anticipationHoldSeconds = 0.45;
const scattersForBonus = 3;

export class SpinPlanBuilder {
  build(result: SpinResult): SpinPlan {
    const plan: ReelStop[] = [];
    let visibleScatters = 0;

    for (const symbols of result.reels) {
      const mode =
        visibleScatters > 0 && visibleScatters < scattersForBonus
          ? 'anticipation'
          : 'normal';
      const delaySeconds = this.getDelaySeconds(plan.at(-1), mode);
      plan.push({ symbols, mode, delaySeconds });

      for (const symbol of symbols) {
        if (symbol === 'SCATTER') {
          visibleScatters++;
        }
      }
    }

    return plan;
  }

  private getDelaySeconds(
    previous: ReelStop | undefined,
    mode: ReelStop['mode'],
  ): number {
    if (!previous) {
      return 0;
    }

    const previousEnd = previous.delaySeconds + stopDurationSeconds;

    if (mode === 'anticipation') {
      return previousEnd + anticipationHoldSeconds;
    }

    if (previous.mode === 'anticipation') {
      return previousEnd;
    }

    return previous.delaySeconds + stopStaggerSeconds;
  }
}
