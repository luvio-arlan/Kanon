"use client";

import type {
  GuidanceCommitment,
  GuidanceFiscalPeriod,
  GuidancePatchRequest,
  GuidancePostRequest,
  GuidanceUnit,
} from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, Input } from "@kanon/ui";
import { type FormEvent, useId } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";

export const BASIS_LABELS = { gaap: "GAAP", non_gaap: "Non-GAAP", unspecified: "未明" } as const;
export const UNIT_LABELS: Record<GuidanceUnit, string> = {
  usd: "金额($B)",
  pct: "百分比(%)",
  usd_per_share: "每股($)",
};

export function unitSuffix(unit: GuidanceUnit | null): string {
  if (unit === "pct") return "%";
  if (unit === "usd_per_share") return "$/股";
  if (unit === "usd") return "$B 十亿美元";
  return "数值";
}

export function toDisplayAmount(value: number | null, unit: GuidanceUnit | null): string {
  if (value === null) return "";
  return unit === "usd" ? String(Number((value / 1e9).toFixed(4))) : String(value);
}

export function parseScaledAmount(raw: FormDataEntryValue | null, unit: GuidanceUnit | null) {
  const text = String(raw ?? "").trim();
  if (!text) return { ok: true as const, value: null as number | null };
  const num = numberFieldValue(text);
  if (!Number.isFinite(num)) return { ok: false as const, error: "请输入有效数字" };
  return { ok: true as const, value: unit === "usd" ? Math.round(num * 1e9) : num };
}

export function buildPatchPayload(params: {
  data: FormData;
  id: string;
  period: GuidanceFiscalPeriod | null;
  basis: GuidanceCommitment["basis"];
  unit: GuidanceUnit | null;
}): { ok: true; payload: GuidancePatchRequest } | { ok: false; error: string } {
  const year = numberFieldValue(String(params.data.get("year") ?? "").trim());
  if (!Number.isInteger(year) || year < 1990 || year > 2100)
    return { ok: false, error: "请输入有效财年" };
  const low = parseScaledAmount(params.data.get("low"), params.unit);
  const high = parseScaledAmount(params.data.get("high"), params.unit);
  if (!low.ok) return low;
  if (!high.ok) return high;
  if (low.value !== null && high.value !== null && low.value > high.value)
    return { ok: false, error: "下限不得高于上限" };
  return {
    ok: true,
    payload: {
      id: params.id,
      targetFiscalYear: year,
      targetFiscalPeriod: params.period ?? undefined,
      basis: params.basis,
      unit: params.unit ?? undefined,
      low: low.value,
      high: high.value,
    },
  };
}

export function buildActualPayload(
  data: FormData,
  item: GuidanceCommitment,
):
  | { ok: true; payload: Extract<GuidancePostRequest, { op: "record_actual" }> }
  | { ok: false; error: string } {
  const parsed = parseScaledAmount(data.get("actual"), item.unit);
  if (!parsed.ok || parsed.value === null) return { ok: false, error: "请输入有效实际值" };
  const url = String(data.get("url") ?? "").trim();
  const quote = String(data.get("quote") ?? "").trim();
  if (!/^https:\/\/.+/.test(url)) return { ok: false, error: "请输入 https:// 来源链接" };
  if (quote.length < 12) return { ok: false, error: "原文摘录至少 12 个字符" };
  return {
    ok: true,
    payload: {
      op: "record_actual",
      id: item.id,
      actualValue: parsed.value,
      source: { url, quote },
    },
  };
}

export function readForm(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

export function FormActions(p: { label: string; busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-2 pt-1">
      <Button type="submit" variant="primary" size="xs" loading={p.busy}>
        <span>{p.label}</span>
      </Button>
      <Button type="button" variant="ghost" size="xs" disabled={p.busy} onClick={p.onCancel}>
        <span>取消</span>
      </Button>
    </div>
  );
}

export function FormChoices<T extends string>(p: {
  label: string;
  values: readonly T[];
  selected: T | null;
  disabled?: boolean;
  onChange: (value: T) => void;
  labels?: Record<T, string>;
}) {
  return (
    <div className="space-y-1">
      <span className="block text-xs text-ink-muted">{p.label}</span>
      <ButtonGroup ariaLabel={p.label}>
        {p.values.map((value) => (
          <ButtonGroupItem
            size="sm"
            key={value}
            disabled={p.disabled}
            selected={p.selected === value}
            onClick={() => p.onChange(value)}
          >
            {p.labels?.[value] ?? value}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

export function FormField(p: {
  label: string;
  name: string;
  type?: string;
  inputMode?: "decimal";
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  step?: string;
  mono?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-ink-muted">
        {p.label}
      </label>
      <Input
        id={id}
        type={p.type ?? "text"}
        inputMode={p.inputMode}
        required={p.required}
        min={p.min}
        max={p.max}
        minLength={p.minLength}
        maxLength={p.maxLength}
        step={p.step}
        name={p.name}
        defaultValue={p.defaultValue}
        placeholder={p.placeholder ?? p.label}
        className={p.mono ? "font-mono" : undefined}
      />
    </div>
  );
}
