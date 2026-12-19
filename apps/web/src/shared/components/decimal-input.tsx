"use client";
import { Input } from "@kanon/ui";
import { type ComponentProps, useState } from "react";
import { parseNumberField } from "../lib/input-values";

type DecimalProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "value" | "onChange" | "min" | "max"
> & {
  value: number;
  min?: number;
  max?: number;
  onValue: (value: number) => void;
};

export function DecimalInput({ value, onValue, min, max, ...props }: DecimalProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (raw: string) => parseNumberField(raw, { min, max });
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={draft ?? String(value)}
      aria-invalid={draft !== null && !parse(draft).ok}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const next = parse(raw);
        if (next.ok) onValue(next.value);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
