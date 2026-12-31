/** Amounts are whole demo credits. A bet of 100 costs 100 credits. */
type Credits = number;

export enum GameMode {
  Base = 'BASE',
  FreeSpins = 'FREE_SPINS',
}

type SymbolId = string;
type ReelIndex = 0 | 1 | 2 | 3 | 4;
type RowIndex = 0 | 1 | 2;
export type Position = readonly [reelIndex: ReelIndex, rowIndex: RowIndex];
type ReelSymbols = readonly [top: SymbolId, middle: SymbolId, bottom: SymbolId];
type Reels = readonly [
  ReelSymbols,
  ReelSymbols,
  ReelSymbols,
  ReelSymbols,
  ReelSymbols,
];

interface WinLine {
  readonly lineId: number;
  /** Symbol the server paid for. The winning positions can also contain Wilds. */
  readonly paySymbol: SymbolId;
  readonly positions: readonly Position[];
  readonly amount: Credits;
}

interface FreeSpinsState {
  /** Number of spins remaining after any award on this spin. */
  readonly remaining: number;
  /** Number of spins awarded since the bonus started. */
  readonly total: number;
  /** Number of new spins awarded on this spin. */
  readonly awarded: number;
  readonly totalWin: Credits;
}

interface SpinResultFields {
  readonly requestId: string;
  /** The original bet is retained during free spins. */
  readonly bet: Credits;
  readonly balance: Credits;
  readonly reels: Reels;
  readonly win: Credits;
  readonly winType: 'NONE' | 'NORMAL' | 'BIG_WIN' | 'MEGA_WIN';
  readonly winLines: readonly WinLine[];
}

export type SpinResult = SpinResultFields &
  (
    | {
        readonly mode: GameMode.Base;
        readonly freeSpins:
          (FreeSpinsState & { readonly event: 'TRIGGER' }) | null;
      }
    | {
        readonly mode: GameMode.FreeSpins;
        readonly freeSpins: FreeSpinsState & {
          readonly event: 'CONTINUE' | 'RETRIGGER' | 'FINISH';
        };
      }
  );
