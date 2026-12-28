export function formatSignedBillions(val: number | null): string {
  if (val === null) return "—";
  const sign = val < 0 ? "-" : "";
  return `${sign}$${Math.abs(val).toFixed(1)}B`;
}

export function summarizeSecChart(
  data: readonly {
    fiscalYear: string;
    revenueBillions: number | null;
    fcfBillions: number | null;
  }[],
): string {
  const first = data[0];
  const last = data[data.length - 1];
  if (!first || !last) return "财报年度曲线：暂无数据";
  return `财报年度曲线 ${first.fiscalYear}–${last.fiscalYear}：营业收入 ${formatSignedBillions(first.revenueBillions)} → ${formatSignedBillions(last.revenueBillions)}，自由现金流 ${formatSignedBillions(first.fcfBillions)} → ${formatSignedBillions(last.fcfBillions)}`;
}

export function summarizeEquityCurve(
  data: readonly { date: string; wealth: number; benchmarkWealth: number }[],
  labels: { series: string; benchmark: string },
): string {
  const first = data[0];
  const last = data[data.length - 1];
  if (!first || !last) return `${labels.series} 净值曲线：暂无数据`;
  const ret = (w: number) => `${w >= 1 ? "+" : ""}${((w - 1) * 100).toFixed(1)}%`;
  return `${labels.series} 净值曲线 ${first.date}–${last.date}：累计 ${ret(last.wealth)}，${labels.benchmark} ${ret(last.benchmarkWealth)}`;
}
