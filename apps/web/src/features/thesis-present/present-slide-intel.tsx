import type {
  GuidanceCommitment,
  GuidanceMetric,
  RedlineChange,
  RedlineChangeKind,
  TradeAction,
} from "@kanon/core";
import { formatPct } from "@kanon/core";
import { Badge, cn, formatMoney } from "@kanon/ui";
import { fmtSignedPct, KpiStrip, type PresentSlideData } from "./present-slide";

const REDLINE_KIND_LABEL: Record<RedlineChangeKind, string> = {
  added_risk: "新增风险",
  removed_risk: "移除风险",
  hedging_up: "措辞趋紧",
  optimism_removed: "收紧乐观",
  definition_change: "口径变更",
  rewritten: "段落重写",
  numbers_only: "纯数字变动",
};

const GUIDANCE_METRIC_LABEL: Record<GuidanceMetric, string> = {
  revenue: "营收",
  gross_margin: "毛利率",
  operating_margin: "营业利润率",
  diluted_eps: "摊薄 EPS",
  capex: "资本开支",
  operating_expenses: "经营费用",
  free_cash_flow: "自由现金流",
  custom: "自定义",
};

const ACTION_LABEL: Record<TradeAction, string> = {
  buy: "首次建仓",
  add: "分批加仓",
  hold: "耐心持有",
  trim: "纪律减仓",
  pass: "放弃观望",
};

function formatGuidanceVal(value: number | null, unit: GuidanceCommitment["unit"]): string {
  if (value === null) return "—";
  if (unit === "pct") return `${formatPct(value)}`;
  if (unit === "usd_per_share") return formatMoney(value, "USD");
  if (Math.abs(value) >= 1e9) return formatMoney(value, "USD", { scale: "B" });
  if (Math.abs(value) >= 1e6)
    return formatMoney(value, "USD", { scale: "M", maximumFractionDigits: 1 });
  return formatMoney(value, "USD");
}

function formatGuidanceRange(item: GuidanceCommitment): string {
  if (item.low !== null && item.high !== null && item.low !== item.high) {
    return `${formatGuidanceVal(item.low, item.unit)}–${formatGuidanceVal(item.high, item.unit)}`;
  }
  return formatGuidanceVal(item.low ?? item.high, item.unit);
}

function renderGuidanceBadge(item: GuidanceCommitment) {
  if (item.status === "draft_ai" || item.status === "draft_legacy") {
    return <Badge variant="warn">待确认</Badge>;
  }
  if (item.outcome === "beat") return <Badge variant="pass">超预期</Badge>;
  if (item.outcome === "in_line") return <Badge variant="titanium">兑现</Badge>;
  if (item.outcome === "miss") return <Badge variant="fail">失约</Badge>;
  if (item.outcome === "unresolvable") return <Badge variant="default">需人工核验</Badge>;
  return <Badge variant="default">待验证</Badge>;
}

function RedlineTokens({ change }: { change: RedlineChange }) {
  const keyed = change.tokens.reduce<
    Array<{ key: string; op: RedlineChange["tokens"][number]["op"]; text: string }>
  >((acc, tok) => {
    acc.push({ key: `${change.id}:${tok.op}:${acc.length}:${tok.text.slice(0, 12)}`, ...tok });
    return acc;
  }, []);
  if (keyed.length === 0) return <>—</>;
  return (
    <>
      {keyed.map((tok) => (
        <span
          key={tok.key}
          className={cn(
            tok.op === "ins" && "rounded-badge bg-status-pass-soft px-1 text-status-pass",
            tok.op === "del" &&
              "rounded-badge bg-status-fail-soft px-1 text-status-fail line-through",
          )}
        >
          {tok.text}{" "}
        </span>
      ))}
    </>
  );
}

export function SlideRedline({ data }: { data: PresentSlideData }) {
  const { redline } = data;
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">跨期披露关键变动</h2>
        {redline ? (
          <span className="font-figure text-xs tabular-nums text-ink-muted">
            {redline.form} · {redline.previousPeriod} → {redline.currentPeriod}
          </span>
        ) : null}
      </div>
      {!redline || redline.changes.length === 0 ? (
        <p className="border-y border-hairline py-6 text-sm text-ink-muted">暂无可比年季报变动</p>
      ) : (
        <div className="divide-y divide-hairline border-y border-hairline">
          {redline.changes.slice(0, 5).map((ch) => (
            <div key={ch.id} className="space-y-1.5 py-3.5">
              <Badge
                variant={
                  ch.severity === "critical" ? "fail" : ch.severity === "warn" ? "warn" : "titanium"
                }
              >
                {REDLINE_KIND_LABEL[ch.kind]}
              </Badge>
              <p className="line-clamp-3 text-sm leading-relaxed text-ink-primary">
                <RedlineTokens change={ch} />
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function SlideGuidance({ data }: { data: PresentSlideData }) {
  const { credibility, guidance } = data;
  const kpis = [
    { label: "已兑现样本", value: String(credibility.resolved) },
    { label: "兑现比例", value: credibility.keptRatio ?? "—" },
    {
      label: "均值偏差",
      value: credibility.meanSurprisePct !== null ? fmtSignedPct(credibility.meanSurprisePct) : "—",
    },
    { label: "在轨条目", value: String(guidance.length) },
  ];
  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">管理层指引信誉</h2>
      <KpiStrip items={kpis} />
      {guidance.length === 0 ? (
        <p className="border-b border-hairline pb-6 text-sm text-ink-muted">暂无已记录指引</p>
      ) : (
        <div className="divide-y divide-hairline border-b border-hairline">
          {guidance.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-figure text-xs tabular-nums text-ink-muted">
                  FY{item.targetFiscalYear ?? "—"} {item.targetFiscalPeriod ?? ""}
                </span>
                <span className="font-medium text-ink-primary">
                  {item.customLabel || GUIDANCE_METRIC_LABEL[item.metric]}
                </span>
                <span className="font-figure text-xs tabular-nums text-ink-secondary">
                  {formatGuidanceRange(item)}
                  {item.actualValue !== null
                    ? ` → 实际 ${formatGuidanceVal(item.actualValue, item.unit)}`
                    : ""}
                </span>
              </div>
              {renderGuidanceBadge(item)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function SlideExit({ data }: { data: PresentSlideData }) {
  const exitEntries = data.thesis.disciplineEntries.filter((e) => e.exitRule.trim().length > 0);
  return (
    <section className="space-y-6">
      <h2 className="text-2xl font-semibold tracking-tight text-ink-primary">离场条件与风控纪律</h2>
      {data.thesis.businessFilter.preMortem ? (
        <div className="border-y border-hairline py-4">
          <div className="text-xs font-medium text-ink-muted">逆向压力推演</div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-primary">
            {data.thesis.businessFilter.preMortem}
          </p>
        </div>
      ) : null}
      {exitEntries.length === 0 ? (
        <p className="border-b border-hairline pb-6 text-sm text-ink-muted">暂无已记录离场条件</p>
      ) : (
        <div className="divide-y divide-hairline border-b border-hairline">
          {exitEntries.slice(0, 6).map((entry) => (
            <div key={entry.id} className="space-y-1.5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="titanium">{ACTION_LABEL[entry.action]}</Badge>
                  <span className="font-figure text-xs tabular-nums text-ink-secondary">
                    {formatMoney(entry.priceAnchor, data.currency)}
                  </span>
                </div>
                <span className="font-figure text-xs tabular-nums text-ink-muted">
                  {entry.createdAt.slice(0, 10)}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-ink-primary">{entry.exitRule}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
