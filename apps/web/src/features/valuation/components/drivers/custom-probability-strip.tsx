"use client";

import { Button, Input } from "@kanon/ui";
import { useState } from "react";

function ProbNumberInput(p: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  onEscape?: () => void;
}) {
  return (
    <Input
      aria-label={p.label}
      type="number"
      min={5}
      max={90}
      value={p.value}
      onChange={(e) => p.onChange(Number(e.target.value) || 0)}
      onKeyDown={(e) => e.key === "Escape" && p.onEscape?.()}
      className="h-6 w-12 px-1.5 text-center font-mono text-xs tabular-nums"
    />
  );
}

function ProbInlineEditor(p: {
  bear: number;
  base: number;
  bull: number;
  onBear: (n: number) => void;
  onBase: (n: number) => void;
  onBull: (n: number) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const sum = p.bear + p.base + p.bull;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        p.onApply();
      }}
      className="flex flex-wrap items-center gap-1.5 rounded-pill border border-strong bg-surface px-2.5 py-1 shadow-button"
    >
      <ProbNumberInput label="悲观概率" value={p.bear} onChange={p.onBear} onEscape={p.onCancel} />
      <span className="text-xs text-ink-muted">/</span>
      <ProbNumberInput label="中性概率" value={p.base} onChange={p.onBase} onEscape={p.onCancel} />
      <span className="text-xs text-ink-muted">/</span>
      <ProbNumberInput label="乐观概率" value={p.bull} onChange={p.onBull} onEscape={p.onCancel} />
      <span
        className={`font-mono text-xs tabular-nums ${sum === 100 ? "text-ink-muted" : "text-status-warn"}`}
      >
        ={sum}%
      </span>
      <Button type="submit" variant="titanium" size="xs">
        应用
      </Button>
      <Button type="button" variant="ghost" size="xs" onClick={p.onCancel}>
        取消
      </Button>
    </form>
  );
}

export function CustomProbabilityPopover(props: {
  bearProb: number;
  baseProb: number;
  bullProb: number;
  onApply: (bearPct: number, basePct: number, bullPct: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [bear, setBear] = useState(() => Math.round(props.bearProb * 100));
  const [base, setBase] = useState(() => Math.round(props.baseProb * 100));
  const [bull, setBull] = useState(() => Math.round(props.bullProb * 100));
  const openEditor = () => {
    setBear(Math.round(props.bearProb * 100));
    setBase(Math.round(props.baseProb * 100));
    setBull(Math.round(props.bullProb * 100));
    setOpen(true);
  };
  if (!open) {
    return (
      <button
        type="button"
        onClick={openEditor}
        className="cursor-pointer rounded-pill border border-hairline bg-surface px-2.5 py-1 text-xs text-ink-secondary shadow-button transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 ease-[var(--ease-kanon)] hover:border-strong hover:text-ink-primary"
      >
        自定义
      </button>
    );
  }
  return (
    <ProbInlineEditor
      bear={bear}
      base={base}
      bull={bull}
      onBear={setBear}
      onBase={setBase}
      onBull={setBull}
      onApply={() => {
        props.onApply(bear, base, bull);
        setOpen(false);
      }}
      onCancel={() => setOpen(false)}
    />
  );
}
