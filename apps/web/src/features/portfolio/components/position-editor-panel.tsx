"use client";

import {
  type KellyWeightSuggestion,
  type PortfolioRole,
  resolveThesisCurrency,
  suggestKellyCappedWeight,
  type ThesisDetail,
} from "@kanon/core";
import {
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupItem,
  formatMoney,
  Input,
  KANON_TRANSITION_FAST,
} from "@kanon/ui";
import { IconAdjustmentsHorizontal, IconCheck } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { numberFieldValue, parseNumberField } from "@/shared/lib/input-values";
import { apiUpdatePortfolioPosition } from "../lib/portfolio-api";

export interface PositionEditorPanelProps {
  thesis: ThesisDetail;
  onUpdated: (updated: ThesisDetail) => void;
}

const ROLE_OPTIONS: ReadonlyArray<{ id: PortfolioRole; label: string }> = [
  { id: "watchlist", label: "观察名单" },
  { id: "starter", label: "试探仓" },
  { id: "core", label: "核心持仓" },
  { id: "exited", label: "已清仓" },
];
const roleLabelOf = (role: PortfolioRole) =>
  ROLE_OPTIONS.find((opt) => opt.id === role)?.label ?? role;

interface PositionDraft {
  role: PortfolioRole;
  weight: string;
  cap: string;
  cost: string;
}

const toDraft = (t: ThesisDetail): PositionDraft => ({
  role: t.portfolioRole,
  weight: String(t.currentWeightPct),
  cap: String(t.targetMaxWeightPct),
  cost: t.avgCostBasis !== null ? String(t.avgCostBasis) : "",
});

function PositionSummaryGrid(p: {
  thesis: ThesisDetail;
  kelly: KellyWeightSuggestion;
  currency: string;
}) {
  const { thesis, kelly, currency } = p;
  const cells = [
    { label: "当前 / 上限", val: `${thesis.currentWeightPct}% / ${thesis.targetMaxWeightPct}%` },
    {
      label: "持仓均价",
      val: thesis.avgCostBasis
        ? formatMoney(thesis.avgCostBasis, currency, { maximumFractionDigits: 1 })
        : "未建仓",
    },
    { label: "半凯利建议", val: `${kelly.minPct}%–${kelly.maxPct}%`, cls: "text-status-pass" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 font-figure text-xs tabular-nums">
      {cells.map((c) => (
        <div key={c.label} className="rounded-control bg-muted/50 px-2.5 py-2">
          <div className="font-sans text-ink-muted">{c.label}</div>
          <div className={`mt-0.5 font-semibold ${c.cls ?? "text-ink-primary"}`}>{c.val}</div>
        </div>
      ))}
    </div>
  );
}

function PositionNumericInputs(p: {
  draft: PositionDraft;
  currency: string;
  onPatch: (patch: Partial<PositionDraft>) => void;
}) {
  const fields = [
    { id: "pos-weight", label: "当前仓位 (%)", key: "weight" as const, step: 0.5, ph: "0" },
    { id: "pos-cap", label: "单票上限 (%)", key: "cap" as const, step: 1, ph: "15" },
    {
      id: "pos-cost",
      label: `持仓成本 (${p.currency})`,
      key: "cost" as const,
      step: 0.5,
      ph: "可选",
    },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {fields.map((f) => (
        <div key={f.id} className="space-y-1">
          <label htmlFor={f.id} className="text-xs text-ink-muted">
            {f.label}
          </label>
          <Input
            id={f.id}
            type="text"
            inputMode="decimal"
            step={f.step}
            value={p.draft[f.key]}
            onChange={(e) => p.onPatch({ [f.key]: e.target.value })}
            placeholder={f.ph}
            className="h-8 font-figure text-xs tabular-nums"
          />
        </div>
      ))}
    </div>
  );
}

function PositionEditForm(p: {
  draft: PositionDraft;
  currency: string;
  saving: boolean;
  rationale: string;
  onPatch: (patch: Partial<PositionDraft>) => void;
  onSave: () => Promise<void>;
}) {
  return (
    <div className="space-y-3 border-t border-hairline pt-3">
      <ButtonGroup ariaLabel="组合定位">
        {ROLE_OPTIONS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            size="sm"
            selected={p.draft.role === opt.id}
            onClick={() => p.onPatch({ role: opt.id })}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <PositionNumericInputs draft={p.draft} currency={p.currency} onPatch={p.onPatch} />
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1 text-xs leading-relaxed text-ink-muted">{p.rationale}</span>
        <Button
          variant="titanium"
          size="sm"
          loading={p.saving}
          onClick={() => void p.onSave()}
          className="shrink-0 whitespace-nowrap"
        >
          {!p.saving ? <IconCheck size={13} stroke={1.5} /> : null}
          <span>保存仓位</span>
        </Button>
      </div>
    </div>
  );
}

function PositionPanelHeader(p: {
  role: PortfolioRole;
  overCap: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-ink-primary">组合仓位与纪律上限</span>
        <Badge variant={p.overCap ? "fail" : "titanium"}>{roleLabelOf(p.role)}</Badge>
        {p.overCap ? <Badge variant="warn">超上限</Badge> : null}
      </div>
      <button
        type="button"
        onClick={p.onToggle}
        className="kanon-hit-area inline-flex cursor-pointer items-center gap-1 rounded-badge px-1.5 py-0.5 text-xs font-medium text-ink-secondary transition-[color,background-color] duration-150 ease-[var(--ease-kanon)] hover:bg-muted/70 hover:text-ink-primary"
      >
        <IconAdjustmentsHorizontal size={13} stroke={1.5} />
        <span>{p.expanded ? "收起" : "编辑仓位"}</span>
      </button>
    </div>
  );
}

function usePositionEditor(thesis: ThesisDetail, onUpdated: (updated: ThesisDetail) => void) {
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<PositionDraft>(() => toDraft(thesis));

  useEffect(() => setDraft(toDraft(thesis)), [thesis]);

  async function handleSave() {
    const parsedCost = numberFieldValue(draft.cost);
    if (draft.cost.trim() && !(parsedCost > 0)) return void toast.error("成本须为正数，留空可清除");
    const weight = parseNumberField(draft.weight, { min: 0, max: 100 });
    const cap = parseNumberField(draft.cap, { min: 1, max: 100 });
    if (!weight.ok || !cap.ok) return void toast.error("请填写 0–100 的权重与 1–100 的权重上限");
    setSaving(true);
    const updated = await apiUpdatePortfolioPosition(thesis.id, {
      portfolioRole: draft.role,
      currentWeightPct: weight.value,
      targetMaxWeightPct: cap.value,
      avgCostBasis: draft.cost.trim() && parsedCost > 0 ? parsedCost : null,
    }).finally(() => setSaving(false));
    if (updated) {
      onUpdated(updated);
      setExpanded(false);
    }
  }
  return { expanded, setExpanded, saving, draft, setDraft, handleSave };
}

export function PositionEditorPanel({ thesis, onUpdated }: PositionEditorPanelProps) {
  const ed = usePositionEditor(thesis, onUpdated);
  const kelly = suggestKellyCappedWeight(thesis);
  const currency = resolveThesisCurrency({ ticker: thesis.ticker });
  return (
    <div className="kanon-surface-specular space-y-3 rounded-panel border border-hairline bg-surface p-4">
      <PositionPanelHeader
        role={thesis.portfolioRole}
        overCap={thesis.currentWeightPct > thesis.targetMaxWeightPct}
        expanded={ed.expanded}
        onToggle={() => ed.setExpanded((v) => !v)}
      />
      <PositionSummaryGrid thesis={thesis} kelly={kelly} currency={currency} />
      <AnimatePresence initial={false}>
        {ed.expanded ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={KANON_TRANSITION_FAST}
            className="overflow-hidden"
          >
            <PositionEditForm
              draft={ed.draft}
              currency={currency}
              saving={ed.saving}
              rationale={kelly.rationale}
              onPatch={(p) => ed.setDraft((prev) => ({ ...prev, ...p }))}
              onSave={ed.handleSave}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
