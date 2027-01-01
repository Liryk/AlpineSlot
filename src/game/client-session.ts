import type { SpinRequest } from './api/spin-api';
import type { SpinResult } from './api/spin-result';
import { isRecord, isSpinResult } from './api/spin-validation';
import { betLevels } from './bet';

export type ClientSession =
  | {
      readonly phase: 'Idle';
      readonly bet: number;
      readonly lastResult: SpinResult | null;
    }
  | {
      readonly phase: 'Pending';
      readonly request: SpinRequest;
      readonly quickStopRequested: boolean;
      readonly lastResult: SpinResult | null;
    }
  | {
      readonly phase: 'Presenting';
      readonly result: SpinResult;
    };

function isBet(value: unknown): value is number {
  return typeof value === 'number' && betLevels.includes(value);
}

export function isClientSession(value: unknown): value is ClientSession {
  if (!isRecord(value)) return false;
  if (value.phase === 'Presenting') {
    return isSpinResult(value.result) && isBet(value.result.bet);
  }
  if (value.lastResult !== null && !isSpinResult(value.lastResult)) {
    return false;
  }
  if (value.phase === 'Idle') return isBet(value.bet);

  const request = value.request;
  return (
    value.phase === 'Pending' &&
    isRecord(request) &&
    typeof request.requestId === 'string' &&
    request.requestId.length > 0 &&
    isBet(request.bet) &&
    typeof value.quickStopRequested === 'boolean'
  );
}
