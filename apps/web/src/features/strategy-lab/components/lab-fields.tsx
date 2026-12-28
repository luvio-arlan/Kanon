"use client";

import { Input } from "@kanon/ui";
import { useEffect, useId, useState } from "react";
import { numberFieldValue } from "@/shared/lib/input-values";

const fmtNum = (v: number) => (Number.isFinite(v) ? String(v) : "");

export function NumberField(p: {
  label: string;
  value: number;
  step: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => fmtNum(p.value));
  useEffect(() => setText(fmtNum(p.value)), [p.value]);
  return (
    <div className="grid gap-1.5 text-xs text-ink-muted">
      <label htmlFor={id}>
        {p.label}
        {p.suffix ? <span className="ml-1 font-mono">{p.suffix}</span> : null}
      </label>
      <Input
        id={id}
        type="text"
        inputMode="decimal"
        step={p.step}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const num = numberFieldValue(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(num)) p.onChange(num);
        }}
        onBlur={() => {
          if (text.trim() === "" || !Number.isFinite(numberFieldValue(text)))
            setText(fmtNum(p.value));
        }}
        className="font-figure tabular-nums"
      />
    </div>
  );
}

export function TextField(p: {
  label: string;
  value: string;
  type?: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5 text-xs text-ink-muted">
      <label htmlFor={id}>{p.label}</label>
      <Input
        id={id}
        type={p.type ?? "text"}
        placeholder={p.placeholder}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className={p.type === "date" ? "px-2.5 font-figure text-xs tabular-nums" : "font-mono"}
      />
    </div>
  );
}
