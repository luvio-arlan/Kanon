"use client";

import { Button, formatMoney } from "@kanon/ui";
import { IconFileSpreadsheet, IconHistory } from "@tabler/icons-react";
import { extractLiveInputsFromVersion } from "../lib/live-model-draft";
import type { SavedModelVersion } from "../lib/model-versions-api";

interface Props {
  versions: SavedModelVersion[];
  currency: string;
  activeVersionId: string | null;
  reopenParityOk: boolean;
  reopenVersion: (version: SavedModelVersion) => void;
  exportXlsx: (id: string) => void;
}

function SnapshotRow({ version: v, model }: { version: SavedModelVersion; model: Props }) {
  const currency = typeof v.outputs.currency === "string" ? v.outputs.currency : model.currency;
  const fmt = (val: unknown) =>
    typeof val === "number" ? formatMoney(val, currency, { maximumFractionDigits: 1 }) : "—";
  const live = extractLiveInputsFromVersion(v);
  const isAligned = model.activeVersionId === v.id && model.reopenParityOk;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink-primary">
          v{v.versionNum} · {v.label}
        </span>
        <time className="font-mono text-ink-muted tabular-nums">{v.createdAt.slice(0, 10)}</time>
        {isAligned ? (
          <span className="rounded-badge bg-canvas px-2 py-0.5 text-ink-secondary">
            当前快照 · 数值一致
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-mono text-ink-secondary tabular-nums">
          DCF {fmt(v.outputs.fairValuePerShare)} · 加权 {fmt(v.outputs.weightedTargetPrice)}
        </span>
        {live ? (
          <Button size="sm" variant="ghost" onClick={() => model.reopenVersion(v)}>
            载入
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          disabled={!live}
          aria-label={`导出 v${v.versionNum} Excel`}
          onClick={() => model.exportXlsx(v.id)}
        >
          <IconFileSpreadsheet size={14} stroke={1.5} />
        </Button>
      </div>
    </li>
  );
}

export function LiveModelVersionsCard(props: Props) {
  if (!props.versions.length) return null;
  return (
    <section className="space-y-2 rounded-card border border-hairline bg-surface p-5">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
        <IconHistory size={14} stroke={1.5} />
        <h3>已归档模型快照 ({props.versions.length})</h3>
      </div>
      <ul className="divide-y divide-hairline">
        {props.versions.map((version) => (
          <SnapshotRow key={version.id} version={version} model={props} />
        ))}
      </ul>
    </section>
  );
}
