import type { SecSnapshot } from "@kanon/core";
import { financialSource } from "../../research-review";
import { planBilingualQuery } from "../../retrieval/query-plan";
import { periodComparison } from "../tools/period-comparison";

const METRICS =
  /营收|收入|毛利率|净利|现金流|应收|存货|库存|盈利质量|财报|每股收益|\b(?:eps|fcf|ocf|revenue|inventory|receivables|cash flow|net income|gross margin)\b/i;
const QUARTER = /季度|单季|半年|滚动|\bttm\b|q[1-4]|quarter/i;

export function annualAnswer(question: string, sec: SecSnapshot | null) {
  if (!METRICS.test(question) || QUARTER.test(question)) return null;
  const periods = planBilingualQuery(question).periods;
  if (periods.length !== 2 || periods.some((p) => p.fiscalPeriod !== "FY")) return null;
  const [from, to] = periods.map((p) => `FY${p.fiscalYear}`).sort();
  if (!from || !to) return null;
  const annuals = sec?.annuals ?? [];
  const missing = [from, to].filter((year) => !annuals.some((a) => a.fiscalYear === year));
  const citation = `${financialSource(sec)} · ${from} → ${to}${sec ? ` · ${sec.fetchedAt}` : ""}`;
  const text = missing.length
    ? `无法比较 ${from} → ${to}，缺少 ${missing.join("、")} 的年度数据。`
    : periodComparison(annuals, from, to, true);
  return { citation, text };
}
