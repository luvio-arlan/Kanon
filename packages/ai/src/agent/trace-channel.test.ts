import { expect, it } from "vitest";
import { createTraceChannel } from "./trace-channel";

it("yields items pushed before and after completion, then ends", async () => {
  const channel = createTraceChannel<number>();
  channel.push(1);
  const done = new Promise<void>((resolve) => {
    setTimeout(() => {
      channel.push(2);
      resolve();
    }, 5);
  });
  const seen: number[] = [];
  for await (const n of channel.drain(done)) seen.push(n);
  expect(seen).toEqual([1, 2]);
});

it("ends when the producer rejects", async () => {
  const channel = createTraceChannel<number>();
  const seen: number[] = [];
  for await (const n of channel.drain(Promise.reject(new Error("x")))) seen.push(n);
  expect(seen).toEqual([]);
});
