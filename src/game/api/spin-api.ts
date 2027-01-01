import type { SpinResult } from './spin-result';

export interface SpinRequest {
  readonly requestId: string;
  readonly bet: number;
}

export interface SpinApi {
  spin(request: SpinRequest): Promise<SpinResult>;
}

export class SpinConnectionError extends Error {
  override readonly name = 'SpinConnectionError';
}
