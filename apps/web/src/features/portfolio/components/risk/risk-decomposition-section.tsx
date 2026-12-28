"use client";

import {
  formatPct,
  type PortfolioRiskResponse,
  PortfolioRiskResponseSchema,
  type RiskBreakdownBlock,
} from "@kanon/core";
import { ButtonGroup, ButtonGroupItem } from "@kanon/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { localToday } from "@/shared/lib/input-values";
import { kanonFetch } from "@/shared/lib/kanon-fetch";
import { CorrelationClusterLines } from "./correlation-cluster-lines";

type RiskBasisMode = "base" | "local";

function RiskHairlineMetric(p: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-3 py-2.5">
      <div className="text-xs text-ink-muted">{p.label}</div>
      <div className="mt-1 font-figure text-sm font-semibold text-ink-primary tabular-nums">
        {p.value}
      </div>
    </div>
  );
}

function RiskContribTable({ rows }: { rows: RiskBreakdownBlock["contributions"] }) {
  return (
    <div className="kanon-scroll-thin kanon-scroll-x overflow-x-auto border-y border-hairline">
      <table className="w-full min-w-[440px] text-left text-xs">
        <thead className="border-b border-hairline text-ink-muted">
          <tr>
            <th className="px-3 py-2 font-medium">标的</th>
            <th className="px-3 py-2 text-right font-medium">NAV 权重</th>
            <th className="px-3 py-2 text-right font-medium">独立波动</th>
            <th className="px-3 py-2 text-right font-medium">边际 MCR</th>
            <th className="px-3 py-2 text-right font-medium">风险占比 PCR</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline font-figure tabular-nums">
          {rows.map((r) => (
            <tr
              key={r.ticker}
              className="transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45"
            >
              <td className="px-3 py-2 font-medium text-ink-primary">{r.ticker}</td>
              <td className="px-3 py-2 text-right text-ink-secondary">{formatPct(r.weightPct)}</td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {r.standaloneVolPct !== null ? `${formatPct(r.standaloneVolPct)}` : "—"}
              </td>
              <td className="px-3 py-2 text-right text-ink-secondary">
                {r.mcrPct !== null ? `${formatPct(r.mcrPct)}` : "—"}
              </td>
              <td className="px-3 py-2 text-right font-medium text-ink-primary">
                {r.pcrPct !== null ? `${formatPct(r.pcrPct)}` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RiskHeaderMeta({ risk, windowDays }: { risk: PortfolioRiskResponse; windowDays: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h3 className="text-xs font-semibold text-ink-muted tabular-nums">
        账本日频风险分解{windowDays > 0 ? `（近 ${windowDays} 交易日）` : ""}
      </h3>
      {risk.navCoveragePct !== null ? (
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          NAV 覆盖率 {formatPct(risk.navCoveragePct)}
        </span>
      ) : null}
      {risk.cashWeightPct !== null ? (
        <span className="font-figure text-xs text-ink-muted tabular-nums">
          现金 {formatPct(risk.cashWeightPct)}
        </span>
      ) : null}
    </div>
  );
}

function RiskUnavailableNotice({ block }: { block: RiskBreakdownBlock }) {
  const missing = block.missingFxCurrencies.join("、");
  const detail = missing
    ? `缺少 ${missing} 历史汇率，无法在基础币种口径下换算组合波动与风险贡献。`
    : (block.unavailableReason ?? "当前口径暂不可用，请切换至本币口径查看。");
  return (
    <div className="border-y border-hairline py-3 text-xs text-ink-muted">
      基础币种（含汇率）风险分解暂不可用：{detail}
    </div>
  );
}

function RiskBlockBody({ block, capPct }: { block: RiskBreakdownBlock; capPct: number }) {
  if (block.status === "unavailable") {
    return <RiskUnavailableNotice block={block} />;
  }
  return (
    <>
      <div className="grid grid-cols-2 divide-x divide-y divide-hairline border-y border-hairline @md:grid-cols-4 @md:divide-y-0">
        <RiskHairlineMetric
          label="组合年化波动"
          value={block.annualizedVolPct !== null ? `${block.annualizedVolPct}%` : "—"}
        />
        <RiskHairlineMetric
          label="组合 Beta"
          value={block.portfolioBeta !== null ? `${block.portfolioBeta}` : "—"}
        />
        <RiskHairlineMetric
          label="分散比 DR"
          value={block.diversificationRatio !== null ? `${block.diversificationRatio}×` : "—"}
        />
        <RiskHairlineMetric
          label="有效押注 ENB / ENH"
          value={`${block.effectiveNumBets ?? "—"} / ${block.effectiveNumHoldings ?? "—"}`}
        />
      </div>
      <RiskContribTable rows={block.contributions} />
      <CorrelationClusterLines clusters={block.clusters} capPct={capPct} />
    </>
  );
}

function RiskDailyCovView({ risk }: { risk: PortfolioRiskResponse }) {
  const [selectedMode, setSelectedMode] = useState<RiskBasisMode | null>(null);
  const defaultMode: RiskBasisMode = risk.baseCurrencyRisk.status === "ready" ? "base" : "local";
  const mode = selectedMode ?? defaultMode;
  const activeBlock = mode === "base" ? risk.baseCurrencyRisk : risk.localSecurityRisk;
  const baseLabel = risk.baseCurrency
    ? `基础币种 ${risk.baseCurrency}（含汇率）`
    : "基础币种（含汇率）";

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RiskHeaderMeta risk={risk} windowDays={activeBlock.windowDays || risk.windowDays} />
        <ButtonGroup ariaLabel="风险计算口径">
          <ButtonGroupItem
            size="sm"
            selected={mode === "base"}
            onClick={() => setSelectedMode("base")}
          >
            {baseLabel}
          </ButtonGroupItem>
          <ButtonGroupItem
            size="sm"
            selected={mode === "local"}
            onClick={() => setSelectedMode("local")}
          >
            本币口径
          </ButtonGroupItem>
        </ButtonGroup>
      </div>
      <RiskBlockBody block={activeBlock} capPct={risk.clusterCapPct} />
    </section>
  );
}

function RiskStatusNotice({ risk }: { risk: PortfolioRiskResponse }) {
  if (risk.status === "currency_unconfirmed") {
    return (
      <section className="border-y border-hairline py-3 text-xs text-ink-muted">
        请先确认账本基础币种，再计算跨币种组合风险分解。
      </section>
    );
  }
  const covPct = risk.navCoveragePct !== null ? `${formatPct(risk.navCoveragePct)}` : null;
  const missingList =
    risk.fxMissingTickers.length > 0
      ? `缺少汇率：${risk.fxMissingTickers.join("、")}`
      : `缺少行情：${risk.missingTickers.join(", ") || "行情同步中"}`;
  const msg =
    risk.status === "insufficient_coverage"
      ? `当前行情 NAV 覆盖率仅 ${covPct ?? "不足"}（低于 60% 阈值），已暂停展示组合波动与风险贡献。`
      : `账本持仓日频行情不足 60 个交易日（${missingList}）。`;
  return (
    <section
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-panel bg-status-warn-soft px-3 py-2.5 text-sm text-ink-primary"
    >
      <span>{msg} 下方依赖日频行情的指标仅供参考。</span>
      {covPct ? <span className="font-figure tabular-nums">NAV 覆盖率 {covPct}</span> : null}
    </section>
  );
}

function usePortfolioRisk(open: boolean) {
  const [state, setState] = useState<{
    risk: PortfolioRiskResponse | null;
    loading: boolean;
    errorMsg: string | null;
  }>({ risk: null, loading: false, errorMsg: null });
  const ctrlRef = useRef<AbortController | null>(null);

  const loadRisk = useCallback(async () => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setState((prev) => ({ ...prev, loading: true, errorMsg: null }));
    const url = `/api/portfolio/risk?asOf=${localToday()}`;
    const res = await kanonFetch(url, PortfolioRiskResponseSchema, { signal: ctrl.signal });
    if (ctrl.signal.aborted) return;
    setState((prev) =>
      res.ok
        ? { risk: res.data, loading: false, errorMsg: null }
        : { risk: prev.risk, loading: false, errorMsg: res.error },
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadRisk();
    return () => ctrlRef.current?.abort();
  }, [open, loadRisk]);

  return { ...state, retry: () => void loadRisk() };
}

export function RiskDecompositionSection({ open }: { open: boolean }) {
  const { risk, loading, errorMsg, retry } = usePortfolioRisk(open);

  if (loading && !risk) {
    return <div className="kanon-shimmer h-28 rounded-panel border border-hairline" />;
  }
  if (errorMsg && !risk) {
    return (
      <div className="flex items-center justify-between gap-2 border-y border-hairline py-3 text-xs text-ink-secondary">
        <span>{errorMsg}</span>
        <button
          type="button"
          onClick={retry}
          className="cursor-pointer font-medium text-ink-primary underline underline-offset-4"
        >
          重试
        </button>
      </div>
    );
  }
  if (!risk || risk.status === "empty") return null;
  if (risk.status !== "ready" || risk.basis === "insufficient_history") {
    return <RiskStatusNotice risk={risk} />;
  }
  return <RiskDailyCovView risk={risk} />;
}
