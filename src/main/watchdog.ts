// DeepSeek Harness 9e7a095561, packages/util/timeout. See LICENSE.deepseek.
// Same adaptation as chromeExtensionIamiko/shared/dsh-timeout.js.
export class TimeoutReason extends Error {
  name = 'TimeoutReason';
  constructor(readonly code: string, readonly timeoutMs: number) {
    super(`${code} after ${timeoutMs}ms`);
  }
}
export const MAX_TIMER_DELAY_MS = 2_147_483_647;

// Electron 28 runs Node 18, which lacks AbortSignal.any.
function anySignal(...signals: AbortSignal[]) {
  const native = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any;
  if (native) return native(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) { controller.abort(signal.reason); break; }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true, signal: controller.signal });
  }
  return controller.signal;
}

export function idleWatchdog(upstream: AbortSignal | undefined, timeoutMs: number, code: string) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMER_DELAY_MS)
    throw new Error(`idleWatchdog timeoutMs must be a positive finite number no greater than ${MAX_TIMER_DELAY_MS}`);
  const timeout = new AbortController();
  const signal = upstream === undefined ? timeout.signal : anySignal(upstream, timeout.signal);
  const reason = new TimeoutReason(code, timeoutMs);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let outstanding = false;
  let disposed = false;
  const arm = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => timeout.abort(reason), timeoutMs);
  };
  return {
    signal,
    async next<T>(iterator: { next(): Promise<T> }): Promise<T> {
      if (disposed) throw new Error('idleWatchdog is disposed');
      if (outstanding) throw new Error('idleWatchdog next is already outstanding');
      outstanding = true;
      arm();
      let rejectExpired!: (error: unknown) => void;
      const expired = new Promise<never>((_, reject) => { rejectExpired = reject; });
      const onAbort = () => rejectExpired(reason);
      timeout.signal.addEventListener('abort', onAbort, { once: true });
      try {
        return await Promise.race([
          iterator.next().finally(() => timeout.signal.removeEventListener('abort', onAbort)),
          expired,
        ]);
      } finally {
        clearTimeout(timer);
        timer = undefined;
        outstanding = false;
      }
    },
    pulse() {
      if (disposed || !outstanding) return;
      arm();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    },
  };
}
