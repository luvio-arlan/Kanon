"use client";

import { Button, ButtonGroup, ButtonGroupItem, Input } from "@kanon/ui";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import type { ComparisonDraftRow } from "./earnings-delta-form-helpers";
import {
  GUIDANCE_VERDICT_LABEL,
  GUIDANCE_VERDICT_ORDER,
  GUIDANCE_VERDICT_TONE,
} from "./earnings-delta-meta";

function ComparisonNumericInputs(p: {
  row: ComparisonDraftRow;
  onChange: (next: ComparisonDraftRow) => void;
}) {
  const { row, onChange } = p;
  return (
    <div className="grid grid-cols-1 gap-2 @md:grid-cols-12">
      <Input
        value={row.metric}
        onChange={(e) => onChange({ ...row, metric: e.target.value })}
        aria-label="指标（如 营收 / EPS）"
        placeholder="指标（如 营收 / EPS）"
        className="h-9 @md:col-span-3"
      />
      <Input
        value={row.unit}
        onChange={(e) => onChange({ ...row, unit: e.target.value })}
        aria-label="单位"
        placeholder="单位"
        className="h-9 @md:col-span-2"
      />
      <Input
        type="text"
        inputMode="decimal"
        value={row.actual}
        onChange={(e) => onChange({ ...row, actual: e.target.value })}
        aria-label="实际值"
        placeholder="实际值"
        className="h-9 @md:col-span-2"
      />
      <Input
        type="text"
        inputMode="decimal"
        value={row.teamForecast}
        onChange={(e) => onChange({ ...row, teamForecast: e.target.value })}
        aria-label="团队预测"
        placeholder="团队预测"
        className="h-9 @md:col-span-2"
      />
      <Input
        value={row.managementGuidance}
        onChange={(e) => onChange({ ...row, managementGuidance: e.target.value })}
        aria-label="管理层指引"
        placeholder="管理层指引"
        className="h-9 @md:col-span-3"
      />
    </div>
  );
}

function ComparisonDraftItem(p: {
  row: ComparisonDraftRow;
  onChange: (next: ComparisonDraftRow) => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-2.5 py-3 first:pt-2 last:pb-0">
      <ComparisonNumericInputs row={p.row} onChange={p.onChange} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ButtonGroup ariaLabel="指引对照结论">
          {GUIDANCE_VERDICT_ORDER.map((gv) => (
            <ButtonGroupItem
              key={gv}
              size="sm"
              tone={GUIDANCE_VERDICT_TONE[gv]}
              selected={p.row.guidanceVerdict === gv}
              onClick={() => p.onChange({ ...p.row, guidanceVerdict: gv })}
            >
              {GUIDANCE_VERDICT_LABEL[gv]}
            </ButtonGroupItem>
          ))}
        </ButtonGroup>
        <Button variant="ghost" size="xs" onClick={p.onRemove} aria-label="删除对比项">
          <IconTrash size={14} stroke={1.5} />
          <span>移除</span>
        </Button>
      </div>
    </div>
  );
}

export function ComparisonRowsEditor(p: {
  rows: readonly ComparisonDraftRow[];
  onAdd: () => void;
  onUpdate: (rowId: string, next: ComparisonDraftRow) => void;
  onRemove: (rowId: string) => void;
}) {
  return (
    <div className="space-y-2 border-t border-hairline pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary">实际 vs 预期 / 指引对比</span>
        <Button variant="ghost" size="xs" onClick={p.onAdd}>
          <IconPlus size={14} stroke={1.5} />
          <span>添加对比行</span>
        </Button>
      </div>
      {p.rows.length > 0 ? (
        <div className="divide-y divide-hairline border-t border-hairline">
          {p.rows.map((row) => (
            <ComparisonDraftItem
              key={row.rowId}
              row={row}
              onChange={(next) => p.onUpdate(row.rowId, next)}
              onRemove={() => p.onRemove(row.rowId)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
