"use client";

import { Field, Input } from "@kanon/ui";
import { todayDateInput } from "./tx-draft";

export function NumberField(p: {
  label: string;
  value: string;
  leading?: string;
  hint?: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={p.label} hint={p.hint}>
      {(control) => (
        <Input
          {...control}
          inputMode="decimal"
          leading={p.leading}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          className="font-figure tabular-nums"
        />
      )}
    </Field>
  );
}

export function TickerField(p: {
  value: string;
  linkedTicker: string | null;
  onChange: (v: string) => void;
}) {
  return (
    <Field label="标的代码" hint={p.linkedTicker ? "已关联研究档案" : undefined}>
      {(control) => (
        <Input
          {...control}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value.toUpperCase())}
          autoComplete="off"
          spellCheck={false}
          placeholder="如 NVDA"
          className="font-mono uppercase placeholder:normal-case"
        />
      )}
    </Field>
  );
}

export function DateField(p: { value: string; onChange: (value: string) => void }) {
  return (
    <Field label="成交日期">
      {(control) => (
        <Input
          {...control}
          type="date"
          value={p.value}
          max={todayDateInput()}
          onChange={(e) => p.onChange(e.target.value)}
          className="font-figure tabular-nums"
        />
      )}
    </Field>
  );
}

export function FormFailure({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-status-fail">
      {message}
    </p>
  );
}
