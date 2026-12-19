type AbortSignalWithAny = typeof AbortSignal & {
  any?: (signals: AbortSignal[]) => AbortSignal;
};

export function combineAbortSignals(
  signals: ReadonlyArray<AbortSignal | undefined | null>,
): AbortSignal | undefined {
  const live = signals.filter((s): s is AbortSignal => Boolean(s));
  if (live.length <= 1) return live[0];
  const native = (AbortSignal as AbortSignalWithAny).any;
  if (typeof native === "function") return native.call(AbortSignal, live);
  const controller = new AbortController();
  const already = live.find((s) => s.aborted);
  if (already) {
    controller.abort(already.reason);
    return controller.signal;
  }
  const detach = () => {
    for (const s of live) s.removeEventListener("abort", onAbort);
  };
  function onAbort(this: AbortSignal) {
    detach();
    controller.abort(this.reason);
  }
  for (const s of live) s.addEventListener("abort", onAbort, { once: true });
  return controller.signal;
}
