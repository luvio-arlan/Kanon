export interface DeferredThesisSync {
  request(): void;
  dispose(): void;
}

export function createDeferredThesisSync(deps: {
  hasPendingDraft: () => boolean;
  refresh: () => Promise<void>;
  onDeferred: () => void;
  retryMs?: number;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}): DeferredThesisSync {
  const schedule = deps.schedule ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.cancel ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const retryMs = deps.retryMs ?? 1500;
  let timer: unknown = null;
  let announced = false;
  let disposed = false;

  const attempt = () => {
    timer = null;
    if (disposed) return;
    if (deps.hasPendingDraft()) {
      if (!announced) deps.onDeferred();
      announced = true;
      timer = schedule(attempt, retryMs);
      return;
    }
    announced = false;
    void deps.refresh().catch(() => {
      if (!disposed) timer = schedule(attempt, retryMs * 2);
    });
  };

  return {
    request() {
      if (disposed || timer !== null) return;
      attempt();
    },
    dispose() {
      disposed = true;
      if (timer !== null) cancel(timer);
      timer = null;
    },
  };
}
