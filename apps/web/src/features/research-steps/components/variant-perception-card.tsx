"use client";

import type { BusinessFilter } from "@kanon/core";
import { Card, cn, Textarea } from "@kanon/ui";

interface VariantFieldConfig {
  code: string;
  key: "consensusView" | "variantPerception" | "keyDebate" | "preMortem";
  label: string;
  placeholder: string;
}

const BUY_SIDE_FIELDS: readonly VariantFieldConfig[] = [
  {
    code: "01",
    key: "consensusView",
    label: "市场一致预期",
    placeholder: "现在的股价相信什么？例如：增速三年内回落到 10%",
  },
  {
    code: "02",
    key: "variantPerception",
    label: "核心预期差",
    placeholder: "我的判断和它差在哪里？为什么市场还没看到？",
  },
  {
    code: "03",
    key: "keyDebate",
    label: "18 个月核心分歧",
    placeholder: "多空双方争的是哪一个数字？",
  },
  {
    code: "04",
    key: "preMortem",
    label: "逆向压力推演",
    placeholder: "假设 18 个月后判断错了，最可能错在哪里？最早会看到什么信号？",
  },
];

function QuadrantHeader({ cfg }: { cfg: VariantFieldConfig }) {
  return (
    <label htmlFor={`vp-${cfg.key}`} className="mb-3 inline-flex items-center gap-2.5">
      <span className="font-figure text-xs text-ink-muted tabular-nums transition-colors duration-200 ease-[var(--ease-kanon)] group-focus-within/cell:text-accent-coral">
        {cfg.code}
      </span>
      <span className="text-sm font-semibold tracking-[-0.01em] text-ink-primary">{cfg.label}</span>
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-pill bg-accent-coral opacity-0 transition-opacity duration-200 group-focus-within/cell:opacity-100"
      />
    </label>
  );
}

function EditorialQuadrantCell({
  cfg,
  index,
  value,
  onChange,
}: {
  cfg: VariantFieldConfig;
  index: number;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div
      className={cn(
        "group/cell relative flex flex-col p-6 transition-colors duration-200 ease-[var(--ease-kanon)] focus-within:bg-canvas/45 @md:p-7",
        index % 2 === 1 && "@3xl:border-l @3xl:border-hairline",
        index >= 2 && "@3xl:border-t @3xl:border-hairline",
      )}
    >
      <QuadrantHeader cfg={cfg} />
      <Textarea
        id={`vp-${cfg.key}`}
        variant="editorial"
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={cfg.placeholder}
      />
    </div>
  );
}

function CompletionDots({ filter }: { filter: BusinessFilter }) {
  const filledCount = BUY_SIDE_FIELDS.filter((f) => filter[f.key].trim().length >= 8).length;
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1.5" aria-hidden="true">
        {BUY_SIDE_FIELDS.map((f) => {
          const filled = filter[f.key].trim().length >= 8;
          return (
            <span
              key={f.key}
              className={cn(
                "h-1.5 w-1.5 rounded-pill transition-colors duration-200",
                filled ? "bg-ink-primary" : "bg-hairline",
              )}
            />
          );
        })}
      </div>
      <span className="font-figure text-xs text-ink-muted tabular-nums">
        {filledCount}/{BUY_SIDE_FIELDS.length}
      </span>
    </div>
  );
}

export function VariantPerceptionCard({
  filter,
  onPatch,
}: {
  filter: BusinessFilter;
  onPatch: (patch: Partial<BusinessFilter>) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-6 py-4 @md:px-7">
        <h2 className="text-reading font-semibold tracking-[-0.015em] text-ink-primary">
          预期差与逆向推演
        </h2>
        <CompletionDots filter={filter} />
      </div>
      <div className="grid grid-cols-1 divide-y divide-hairline @3xl:grid-cols-2 @3xl:divide-y-0">
        {BUY_SIDE_FIELDS.map((cfg, idx) => (
          <EditorialQuadrantCell
            key={cfg.key}
            cfg={cfg}
            index={idx}
            value={filter[cfg.key]}
            onChange={(val) => onPatch({ [cfg.key]: val })}
          />
        ))}
      </div>
    </Card>
  );
}
