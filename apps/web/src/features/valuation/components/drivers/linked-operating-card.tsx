"use client";

import {
  calculateLinkedOperatingModel,
  deriveDefaultLinkedDrivers,
  type LinkedOperatingDrivers,
  type LinkedOperatingModelResult,
  type OperatingCaseDrivers,
  type SecAnnualFinancial,
} from "@kanon/core";
import { Badge, Button, Card, DisciplineSwitch, formatMoney } from "@kanon/ui";
import { IconArrowDownRight, IconTableOptions } from "@tabler/icons-react";
import { useState } from "react";
import { DriverNumInput } from "../ev-owner-fcf-card";
import {
  type BaseSeedInputs,
  deriveHistoricalSeed,
  isSeedComplete,
  LINKED_CORE_FIELDS,
  LinkedSeedSetup,
} from "./linked-seed-setup";

type CaseKey = "bear" | "base" | "bull";

const CASE_ROWS: ReadonlyArray<{ key: CaseKey; label: string }> = [
  { key: "bear", label: "悲观" },
  { key: "base", label: "中性" },
  { key: "bull", label: "乐观" },
];

function fmtCurB(val: number, currency: string): string {
  return formatMoney(val * 1e9, currency, { scale: "B", maximumFractionDigits: 1 });
}

function CaseDriverRow(p: {
  label: string;
  currency: string;
  val: OperatingCaseDrivers;
  targetPrice: number;
  eps: number;
  ownerFcfB: number;
  growthCapexB: number;
  onPatch: (next: Partial<OperatingCaseDrivers>) => void;
}) {
  return (
    <div className="grid grid-cols-2 items-end gap-2.5 py-3 @3xl:grid-cols-3 @5xl:grid-cols-7">
      <div className="col-span-2 flex items-center justify-between @3xl:col-span-3 @5xl:col-span-1 @5xl:block">
        <span className="text-xs font-semibold text-ink-primary">{p.label}</span>
        <div className="font-figure text-xs text-accent-coral tabular-nums">
          {formatMoney(p.targetPrice, p.currency, { maximumFractionDigits: 1 })} · EPS{" "}
          {formatMoney(p.eps, p.currency, { maximumFractionDigits: 1 })}
        </div>
        <div className="font-figure text-xs text-ink-muted tabular-nums">
          FCF {fmtCurB(p.ownerFcfB, p.currency)}
          {p.growthCapexB > 0 ? ` · 增长CapEx ${fmtCurB(p.growthCapexB, p.currency)}` : ""}
        </div>
      </div>
      {LINKED_CORE_FIELDS.map((f) => (
        <DriverNumInput
          key={f.key}
          compact
          label={f.label}
          value={f.read(p.val)}
          step={f.step}
          onChange={(nextVal) =>
            p.onPatch(
              f.key === "evFcfMultiple"
                ? { evFcfMultiple: nextVal, terminalMultiple: nextVal }
                : { [f.key]: nextVal },
            )
          }
        />
      ))}
    </div>
  );
}

function LinkedModelFooter(p: {
  base: LinkedOperatingModelResult["base"];
  currency: string;
  sbcAsCash: boolean;
  onToggleSbc: () => void;
  onApply: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3.5">
      <div className="flex flex-wrap items-center gap-3 font-figure text-xs text-ink-secondary tabular-nums">
        <span>
          中性远期营收{" "}
          <strong className="text-ink-primary">{fmtCurB(p.base.endingRevenueB, p.currency)}</strong>{" "}
          · 期间累积 FCF{" "}
          <strong className="text-ink-primary">{fmtCurB(p.base.cumulativeFcfB, p.currency)}</strong>{" "}
          · 年化 <strong className="text-accent-coral">{p.base.cagrPct}%</strong>
        </span>
        <DisciplineSwitch
          compact
          label={p.sbcAsCash ? "从 FCF 额外扣 SBC" : "不重复扣减 SBC"}
          isSelected={p.sbcAsCash}
          onChange={p.onToggleSbc}
        />
      </div>
      <Button variant="primary" size="sm" onClick={p.onApply}>
        <IconArrowDownRight size={14} stroke={1.5} />
        <span>联动写入三情景</span>
      </Button>
    </div>
  );
}

function LinkedModelBody(p: {
  drivers: LinkedOperatingDrivers;
  model: LinkedOperatingModelResult;
  currency: string;
  onPatchCase: (key: CaseKey, patch: Partial<OperatingCaseDrivers>) => void;
  onToggleSbc: () => void;
  onApply: () => void;
}) {
  return (
    <>
      <div className="divide-y divide-hairline">
        {CASE_ROWS.map((row) => (
          <CaseDriverRow
            key={row.key}
            label={row.label}
            currency={p.currency}
            val={p.drivers[row.key]}
            targetPrice={p.model[row.key].evFcfTargetPrice}
            eps={p.model[row.key].impliedEps}
            ownerFcfB={p.model[row.key].endingOwnerFcfB}
            growthCapexB={p.model[row.key].endingGrowthCapexB}
            onPatch={(patch) => p.onPatchCase(row.key, patch)}
          />
        ))}
      </div>
      <LinkedModelFooter
        base={p.model.base}
        currency={p.currency}
        sbcAsCash={Boolean(p.drivers.treatSbcAsCashCost)}
        onToggleSbc={p.onToggleSbc}
        onApply={p.onApply}
      />
    </>
  );
}

interface LinkedOperatingCardProps {
  currentPrice: number;
  horizonYears: number;
  currency?: string;
  currentRevenueB: number;
  currentSharesM: number;
  cashB: number;
  totalDebtB: number;
  secAnnuals: readonly SecAnnualFinancial[];
  latestAnnual: SecAnnualFinancial | null;
  linkedDrivers?: LinkedOperatingDrivers;
  onChangeDrivers: (next: LinkedOperatingDrivers) => void;
  onApplyAllCases: (targets: { bear: number; base: number; bull: number }) => void;
}

function LinkedHeaderBar(p: { horizonYears: number; netCashB: number | null; currency: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <IconTableOptions size={16} stroke={1.5} className="text-ink-muted" />
        <h3 className="text-sm font-semibold text-ink-primary">
          三情景联动经营与现金流模型（{p.horizonYears} 年）
        </h3>
      </div>
      {p.netCashB !== null ? (
        <Badge variant="titanium">中性期末净现金 {fmtCurB(p.netCashB, p.currency)}</Badge>
      ) : null}
    </div>
  );
}

export function LinkedOperatingCard(props: LinkedOperatingCardProps) {
  const currency = props.currency ?? "USD";
  const [draftSeed, setDraftSeed] = useState<BaseSeedInputs>(() =>
    deriveHistoricalSeed(props.secAnnuals, props.latestAnnual),
  );
  const drivers = props.linkedDrivers;
  const model = drivers ? calculateLinkedOperatingModel({ ...props, drivers }) : null;
  const onApply = () => {
    if (!model) return;
    props.onApplyAllCases({
      bear: model.bear.evFcfTargetPrice,
      base: model.base.evFcfTargetPrice,
      bull: model.bull.evFcfTargetPrice,
    });
  };
  return (
    <Card className="space-y-4 p-5">
      <LinkedHeaderBar
        horizonYears={props.horizonYears}
        netCashB={model ? model.base.endingNetCashB : null}
        currency={currency}
      />
      {drivers && model ? (
        <LinkedModelBody
          drivers={drivers}
          model={model}
          currency={currency}
          onPatchCase={(key, patch) =>
            props.onChangeDrivers({ ...drivers, [key]: { ...drivers[key], ...patch } })
          }
          onToggleSbc={() =>
            props.onChangeDrivers({ ...drivers, treatSbcAsCashCost: !drivers.treatSbcAsCashCost })
          }
          onApply={onApply}
        />
      ) : (
        <LinkedSeedSetup
          seed={draftSeed}
          onPatchSeed={(patch) => setDraftSeed((prev) => ({ ...prev, ...patch }))}
          onInitialize={() =>
            isSeedComplete(draftSeed) &&
            props.onChangeDrivers(deriveDefaultLinkedDrivers(draftSeed))
          }
        />
      )}
    </Card>
  );
}
