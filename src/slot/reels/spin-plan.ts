export interface ReelStop<TSymbol = string> {
  readonly symbols: readonly TSymbol[];
  readonly mode: 'normal' | 'anticipation';
  readonly delaySeconds: number;
}

export type SpinPlan<TSymbol = string> = readonly ReelStop<TSymbol>[];
