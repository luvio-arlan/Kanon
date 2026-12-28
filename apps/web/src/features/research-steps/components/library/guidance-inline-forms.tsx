"use client";

import type {
  GuidanceCommitment,
  GuidanceFiscalPeriod,
  GuidancePatchRequest,
  GuidancePostRequest,
  GuidanceUnit,
} from "@kanon/core";
import { useState } from "react";
import { toast } from "sonner";
import {
  BASIS_LABELS,
  buildActualPayload,
  buildPatchPayload,
  FormActions,
  FormChoices,
  FormField,
  readForm,
  toDisplayAmount,
  UNIT_LABELS,
  unitSuffix,
} from "./guidance-form-helpers";

type FormProps<T> = {
  item: GuidanceCommitment;
  busy: boolean;
  onCancel: () => void;
  onSave: (body: T) => Promise<boolean>;
};

function DraftRangeFields({ item, unit }: { item: GuidanceCommitment; unit: GuidanceUnit | null }) {
  const suffix = unitSuffix(unit);
  return (
    <div className="grid grid-cols-1 gap-2 @md:grid-cols-3">
      <FormField
        label="目标财年"
        name="year"
        type="text"
        inputMode="decimal"
        required
        min={1990}
        max={2100}
        step="1"
        mono
        defaultValue={item.targetFiscalYear ? String(item.targetFiscalYear) : ""}
      />
      <FormField
        label={`下限 (${suffix})`}
        name="low"
        type="text"
        inputMode="decimal"
        step="any"
        mono
        defaultValue={toDisplayAmount(item.low, item.unit)}
      />
      <FormField
        label={`上限 (${suffix})`}
        name="high"
        type="text"
        inputMode="decimal"
        step="any"
        mono
        defaultValue={toDisplayAmount(item.high, item.unit)}
      />
    </div>
  );
}

function DraftChoiceGroups(p: {
  period: GuidanceFiscalPeriod | null;
  basis: GuidanceCommitment["basis"];
  unit: GuidanceUnit | null;
  busy: boolean;
  onPeriod: (v: GuidanceFiscalPeriod) => void;
  onBasis: (v: GuidanceCommitment["basis"]) => void;
  onUnit: (v: GuidanceUnit) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3">
      <FormChoices
        label="目标期间"
        values={["FY", "Q1", "Q2", "Q3", "Q4"] as const}
        selected={p.period}
        disabled={p.busy}
        onChange={p.onPeriod}
      />
      <FormChoices
        label="会计口径"
        values={["gaap", "non_gaap", "unspecified"] as const}
        labels={BASIS_LABELS}
        selected={p.basis}
        disabled={p.busy}
        onChange={p.onBasis}
      />
      <FormChoices
        label="计量单位"
        values={["usd", "pct", "usd_per_share"] as const}
        labels={UNIT_LABELS}
        selected={p.unit}
        disabled={p.busy}
        onChange={p.onUnit}
      />
    </div>
  );
}

export function GuidanceDraftPatchForm(props: FormProps<GuidancePatchRequest>) {
  const { item, busy, onSave, onCancel } = props;
  const [period, setPeriod] = useState(item.targetFiscalPeriod);
  const [basis, setBasis] = useState(item.basis);
  const [unit, setUnit] = useState<GuidanceUnit | null>(item.unit);

  async function submit(data: FormData) {
    const built = buildPatchPayload({ data, id: item.id, period, basis, unit });
    if (!built.ok) return void toast.error(built.error);
    if (await onSave(built.payload)) onCancel();
  }

  return (
    <form
      className="mt-2 grid w-full gap-2.5 rounded-panel border border-hairline bg-canvas/50 p-3"
      onSubmit={(e) => void submit(readForm(e))}
    >
      <DraftRangeFields item={item} unit={unit} />
      <DraftChoiceGroups
        period={period}
        basis={basis}
        unit={unit}
        busy={busy}
        onPeriod={setPeriod}
        onBasis={setBasis}
        onUnit={setUnit}
      />
      <FormActions label="保存" busy={busy} onCancel={onCancel} />
    </form>
  );
}

export function GuidanceManualActualForm({
  item,
  busy,
  onSave,
  onCancel,
}: FormProps<Extract<GuidancePostRequest, { op: "record_actual" }>>) {
  async function submit(data: FormData) {
    const built = buildActualPayload(data, item);
    if (!built.ok) return void toast.error(built.error);
    if (await onSave(built.payload)) onCancel();
  }

  return (
    <form
      className="mt-2 grid w-full gap-2.5 rounded-panel border border-hairline bg-canvas/50 p-3"
      onSubmit={(e) => void submit(readForm(e))}
    >
      <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
        <FormField
          label={`实际值 (${unitSuffix(item.unit)})`}
          name="actual"
          type="text"
          inputMode="decimal"
          step="any"
          required
          mono
        />
        <FormField
          label="来源链接"
          name="url"
          type="url"
          required
          maxLength={500}
          placeholder="https://…"
        />
      </div>
      <FormField
        label="原文摘录"
        name="quote"
        required
        minLength={12}
        maxLength={600}
        placeholder="粘贴业绩公告或电话会原文（至少 12 字）"
      />
      <FormActions label="提交实际值" busy={busy} onCancel={onCancel} />
    </form>
  );
}
