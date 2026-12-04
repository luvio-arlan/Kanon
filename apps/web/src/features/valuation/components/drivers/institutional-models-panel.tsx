"use client";

import type { LiveModelReadyResult } from "@kanon/core";
import { Button, formatMoney, Input } from "@kanon/ui";
import { IconBookmark } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  type InstitutionalModelsPanelProps,
  useInstitutionalModels,
} from "../../lib/use-institutional-models";
import { LiveModelVersionsCard } from "../live-model-versions-card";
import { ImplicitAssumptionsBar, UnifiedValuationBand } from "./valuation-band-strip";

type Model = ReturnType<typeof useInstitutionalModels>;

const CORE_FIELDS = [
  ["waccPct", "WACC (%)", 0.5],
  ["initialRevenueGrowthPct", "高增速 CAGR (%)", 1],
  ["initialEbitMarginPct", "EBIT 利润率 (%)", 1],
  ["salesToCapitalRatio", "营收/资本效率", 0.2],
] as const;

const INVALID_RANGE_MSG = "输入超出合理范围或 WACC 须高于永续增长率 0.5% 以上";

function BufferedNumInput({
  id,
  label,
  step,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  step: number;
  value: number;
  onCommit: (next: number) => boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState(String(value));
  const [rejected, setRejected] = useState(false);
  const displayed = editing ? raw : String(value);
  return (
    <label htmlFor={id} className="block space-y-1 text-xs text-ink-secondary">
      <span>{label}</span>
      <Input
        id={id}
        type="number"
        step={step}
        aria-invalid={rejected || undefined}
        value={displayed}
        onFocus={() => {
          setRaw(String(value));
          setRejected(false);
          setEditing(true);
        }}
        onBlur={() => {
          if (rejected) toast.error(INVALID_RANGE_MSG);
          setRejected(false);
          setEditing(false);
        }}
        onChange={(e) => {
          const text = e.target.value;
          setRaw(text);
          const parsed = Number(text);
          if (text.trim() === "" || !Number.isFinite(parsed)) return setRejected(false);
          setRejected(!onCommit(parsed));
        }}
        className="font-mono tabular-nums"
      />
    </label>
  );
}

function ProvenanceFields({ m }: { m: Model }) {
  const meta = m.drivers.assumptionMeta.model ?? { owner: "", note: "", updatedAt: "" };
  const updateMeta = (field: "owner" | "note", value: string) =>
    m.edit({
      assumptionMeta: {
        ...m.drivers.assumptionMeta,
        model: { ...meta, [field]: value, updatedAt: new Date().toISOString() },
      },
    });
  return (
    <div className="grid grid-cols-1 items-end gap-3 text-xs text-ink-secondary sm:grid-cols-[160px_1fr_auto]">
      <label htmlFor="live-owner" className="block space-y-1">
        <span>负责人</span>
        <Input
          id="live-owner"
          maxLength={60}
          placeholder="如：研究组"
          value={meta.owner}
          onChange={(e) => updateMeta("owner", e.target.value)}
        />
      </label>
      <label htmlFor="live-note" className="block space-y-1">
        <span>假设备注</span>
        <Input
          id="live-note"
          maxLength={300}
          placeholder="记录关键驱动依据"
          value={meta.note}
          onChange={(e) => updateMeta("note", e.target.value)}
        />
      </label>
      <span className="pb-2 font-mono text-ink-muted tabular-nums">
        基准价日期 · {m.drivers.priceAsOf}
      </span>
    </div>
  );
}

function ModelFields({ m }: { m: Model }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CORE_FIELDS.map(([field, label, step]) => (
          <BufferedNumInput
            key={field}
            id={field}
            label={label}
            step={step}
            value={m.drivers[field]}
            onCommit={(next) => m.edit({ [field]: next }, true)}
          />
        ))}
      </div>
      <ProvenanceFields m={m} />
      <ImplicitAssumptionsBar
        vals={m.drivers}
        onChange={(field, next) => m.edit({ [field]: next }, true)}
      />
    </>
  );
}

function ModelResults({
  live,
  band,
}: {
  live: LiveModelReadyResult;
  band: NonNullable<Model["band"]>;
}) {
  const targets = [
    ["悲观", live.scenarios.bear.fairValuePerShare, false],
    ["乐观", live.scenarios.bull.fairValuePerShare, false],
    ["概率加权目标", live.weightedTargetPrice, true],
  ] as const;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-hairline pt-3 text-xs tabular-nums">
        {targets.map(([label, value, highlight]) => (
          <span key={label} className={highlight ? "text-ink-primary" : "text-ink-secondary"}>
            {label}{" "}
            <strong
              className={highlight ? "font-mono text-accent-coral" : "font-mono text-ink-primary"}
            >
              {formatMoney(value, live.currency, { maximumFractionDigits: 1 })}
            </strong>
          </span>
        ))}
      </div>
      <UnifiedValuationBand
        currency={live.currency}
        dcfFairValue={live.baseDcf.fairValuePerShare}
        currentPrice={live.currentPrice}
        mcP10={band.mc.p10}
        mcP50={band.mc.p50}
        mcP90={band.mc.p90}
        probAboveCurrent={band.mc.probExceedCurrentPricePct}
        impliedCapYears={band.cap.impliedCapYears}
        terminalSharePct={live.baseDcf.terminalValueSharePct}
        valueDestroyingGrowth={live.baseDcf.valueDestroyingGrowth}
      />
    </>
  );
}

export function InstitutionalModelsPanel(props: InstitutionalModelsPanelProps) {
  const m = useInstitutionalModels(props);
  if (m.liveModel.status === "template_inapplicable") {
    return (
      <section className="rounded-card border border-hairline bg-surface p-5 text-xs text-ink-secondary">
        请切换至同业估值，或结合 P/B-ROE、内含价值、FFO/AFFO 框架评估本标的。
      </section>
    );
  }
  if (m.liveModel.status !== "ready") {
    return (
      <section className="rounded-card border border-hairline bg-surface p-5 text-xs text-ink-muted">
        {m.liveModel.reason}
      </section>
    );
  }
  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-card border border-hairline bg-surface p-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink-primary">
            三阶段 FCFF DCF（基期 {m.liveModel.base.fiscalYear} · {m.liveModel.currency}）
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {m.hasUnsavedDraft ? (
              <span className="text-xs text-ink-muted">草稿未归档（导出前请先保存快照）</span>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              loading={m.saving}
              onClick={() => void m.snapshot()}
            >
              <IconBookmark size={14} stroke={1.5} />
              <span>保存快照</span>
            </Button>
          </div>
        </header>
        <ModelFields m={m} />
        {m.band ? <ModelResults live={m.liveModel} band={m.band} /> : null}
      </section>
      <LiveModelVersionsCard {...m} currency={props.currency} />
    </div>
  );
}
