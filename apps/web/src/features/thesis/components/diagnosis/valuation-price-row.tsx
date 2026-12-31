"use client";

import {
  DIAGNOSIS_SEVERITY_LABEL,
  type DiagnosisFinding,
  effectiveQuoteBasis,
  type MarketQuoteSnapshot,
  resolveThesisCurrency,
} from "@kanon/core";
import { cn, formatQuotePrice } from "@kanon/ui";
import { diagnosisStateTone } from "@/shared/components/diagnosis-state";
import { AskFinding } from "./finding-row";

export interface DiagnosisPrice {
  reference: number;
  settled: boolean;
  quote: MarketQuoteSnapshot | null;
}

function priceCopy(
  ticker: string,
  { reference, quote, settled }: DiagnosisPrice,
  finding?: DiagnosisFinding,
) {
  const currency = resolveThesisCurrency({ ticker });
  const price = formatQuotePrice(quote?.effectivePrice ?? reference, currency);
  const label = quote ? effectiveQuoteBasis(quote).label : "档案参考价";
  const title = `${label} ${price}`;
  if (finding) return finding.title.replace(/^现价已?/, () => `${title}，`);
  if (!settled) return `${title} · 正在核对市场报价`;
  if (!quote) return `暂无匹配的市场报价，诊断采用${title}`;
  if (Math.abs(quote.effectivePrice - reference) < 0.005) return `${title} · 与档案参考价一致`;
  return `诊断按${title} 重算，模型仍保留参考价 ${formatQuotePrice(reference, currency)}`;
}

export function ValuationPriceRow(p: {
  ticker: string;
  price: DiagnosisPrice;
  finding?: DiagnosisFinding;
  onAsk: (question: string) => void;
}) {
  const { finding } = p;
  const title = priceCopy(p.ticker, p.price, finding);
  const question = finding?.question ?? "核对当前估值使用的价格和时间，现价隐含的盈利假设是什么？";
  return (
    <li className="flex items-start gap-4 py-2.5">
      <span
        className={cn(
          "mt-1.5 w-14 shrink-0 whitespace-nowrap text-xs font-medium",
          finding ? diagnosisStateTone(finding.severity) : "text-ink-muted",
        )}
      >
        {finding ? DIAGNOSIS_SEVERITY_LABEL[finding.severity] : "估值用价"}
      </span>
      <span className="min-w-0 flex-1 pt-1 text-sm text-ink-primary tabular-nums">{title}</span>
      <AskFinding title={title} onAsk={() => p.onAsk(question)} />
    </li>
  );
}
