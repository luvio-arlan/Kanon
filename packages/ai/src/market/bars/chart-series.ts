import { roundTo, type SparklinePoint } from "@kanon/core";

function formatMonthLabel(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  return `${String(d.getUTCFullYear()).slice(-2)}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthlyCloses(timestamps: readonly number[], closes: readonly (number | null)[]) {
  const points: SparklinePoint[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts === "number" && typeof close === "number" && close > 0) {
      points.push({ label: formatMonthLabel(ts), price: roundTo(close, 2) });
    }
  }
  return points.slice(-6);
}
