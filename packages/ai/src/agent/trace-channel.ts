export function createTraceChannel<T>() {
  const buffer: T[] = [];
  let wake: (() => void) | null = null;
  const notify = () => {
    const resume = wake;
    wake = null;
    resume?.();
  };
  return {
    push(item: T) {
      buffer.push(item);
      notify();
    },
    async *drain(done: Promise<unknown>): AsyncGenerator<T> {
      let settled = false;
      done.then(
        () => {
          settled = true;
          notify();
        },
        () => {
          settled = true;
          notify();
        },
      );
      while (!settled || buffer.length > 0) {
        const next = buffer.shift();
        if (next !== undefined) {
          yield next;
          continue;
        }
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    },
  };
}
