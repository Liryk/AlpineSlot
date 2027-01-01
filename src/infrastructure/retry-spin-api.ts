import {
  SpinConnectionError,
  type SpinApi,
  type SpinRequest,
} from '../game/api/spin-api';
import type { SpinResult } from '../game/api/spin-result';

const timeoutMs = 3_000;
const retryDelaysMs = [500, 1_000];

export class RetrySpinApi implements SpinApi {
  constructor(private readonly api: SpinApi) {}

  async spin(request: SpinRequest): Promise<SpinResult> {
    for (const delayMs of retryDelaysMs) {
      try {
        return await this.spinWithTimeout(request);
      } catch (error) {
        if (!(error instanceof SpinConnectionError)) throw error;
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
    }

    return this.spinWithTimeout(request);
  }

  private async spinWithTimeout(request: SpinRequest): Promise<SpinResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new SpinConnectionError('Spin request timed out.'));
      }, timeoutMs);
    });

    try {
      return await Promise.race([this.api.spin(request), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
