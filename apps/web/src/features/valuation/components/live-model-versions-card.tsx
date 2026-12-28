"use client";

import { Badge, Button, Card, formatMoney } from "@kanon/ui";
import { IconFileSpreadsheet, IconHistory } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { kanonDownloadFile } from "@/shared/lib/kanon-fetch";
import { extractLiveInputsFromVersion } from "../lib/live-model-draft";
import type { SavedModelVersion } from "../lib/model-versions-api";

function ExportHint({ hint }: { hint?: string }) {
  if (!hint) return null;
  return (
    <span id="excel-export-hint" className="text-xs text-ink-muted">
      {hint}
    </span>
  );
}

export function ExportLiveXlsxButton({
  thesisId,
  ticker,
  inapplicableSector,
  hasCompleteSecBase,
}: {
  thesisId: string;
  ticker: string;
  inapplicableSector: boolean;
  hasCompleteSecBase: boolean;
}) {
  const [exporting, setExporting] = useState(false);
  const disabledHint = inapplicableSector
    ? "当前标的为金融/REIT，标准非金融 FCFF 模板不适用"
    : !hasCompleteSecBase
      ? "缺少 SEC 现金或有息负债基数，暂不可导出活公式 Excel"
      : undefined;
  async function handleExport() {
    if (exporting) return;
    setExporting(true);
    try {
      const slug = ticker.toLowerCase().replace(/[^a-z0-9]/g, "") || "thesis";
      const res = await kanonDownloadFile(
        `/api/export/thesis/${thesisId}?format=xlsx`,
        `kanon-${slug}-live-model.xlsx`,
      );
      if (!res.ok) toast.error(res.error);
    } finally {
      setExporting(false);
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        loading={exporting}
        disabled={disabledHint !== undefined}
        aria-describedby={disabledHint ? "excel-export-hint" : undefined}
        onClick={() => void handleExport()}
      >
        <IconFileSpreadsheet size={14} stroke={1.5} />
        <span>导出活公式 Excel</span>
      </Button>
      <ExportHint hint={disabledHint} />
    </span>
  );
}

interface Props {
  versions: SavedModelVersion[];
  currency: string;
  activeVersionId: string | null;
  reopenParityOk: boolean;
  reopenVersion: (version: SavedModelVersion) => void;
  exportXlsx: (id: string) => void | Promise<void>;
}

function SnapshotRow({ version: v, model }: { version: SavedModelVersion; model: Props }) {
  const currency = typeof v.outputs.currency === "string" ? v.outputs.currency : model.currency;
  const fmt = (val: unknown) =>
    typeof val === "number" ? formatMoney(val, currency, { maximumFractionDigits: 1 }) : "—";
  const live = extractLiveInputsFromVersion(v);
  const isVerified = v.outputs.serverRecomputed === true && Boolean(live);
  const isAligned = isVerified && model.activeVersionId === v.id && model.reopenParityOk;
  return (
    <li className="-mx-5 flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-xs transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink-primary">
          v{v.versionNum} · {v.label}
        </span>
        <time className="font-figure text-ink-muted tabular-nums">{v.createdAt.slice(0, 10)}</time>
        {isAligned ? (
          <Badge variant="pass">当前快照 · 数值一致</Badge>
        ) : !isVerified ? (
          <Badge variant="default">历史快照</Badge>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-figure text-ink-secondary tabular-nums">
          {isVerified
            ? `DCF ${fmt(v.outputs.fairValuePerShare)} · 加权 ${fmt(v.outputs.weightedTargetPrice)}`
            : `记录值 ${fmt(v.outputs.fairValuePerShare)}`}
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
          onClick={() => void model.exportXlsx(v.id)}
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
    <Card className="space-y-2 p-5">
      <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
        <IconHistory size={14} stroke={1.5} className="text-ink-muted" />
        <h3>已归档模型快照 ({props.versions.length})</h3>
      </div>
      <ul className="divide-y divide-hairline">
        {props.versions.map((version) => (
          <SnapshotRow key={version.id} version={version} model={props} />
        ))}
      </ul>
    </Card>
  );
}
