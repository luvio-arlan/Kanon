"use client";

import { formatOdds, type RevisionSnapshot, type ThesisRevision } from "@kanon/core";
import { Badge, Button, Card } from "@kanon/ui";
import { IconGitCompare, IconHistory } from "@tabler/icons-react";
import { useState } from "react";
import { formatRevisionMoney } from "../../lib/revision-format";
import { CognitiveDiffPanel, STEP_LABELS } from "./revision-diff";

function RevisionRow({ item, currency }: { item: ThesisRevision; currency: string }) {
  const ratio = formatOdds(item.riskRewardRatio);
  return (
    <article className="-mx-6 px-6 py-4 transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="titanium">{STEP_LABELS[item.step]}</Badge>
          <span className="font-figure text-ink-secondary tabular-nums">
            现价 {formatRevisionMoney(item.currentPrice, currency)} → 目标{" "}
            {formatRevisionMoney(item.baseTargetPrice, currency)}
          </span>
          <span aria-hidden="true" className="text-ink-muted">
            ·
          </span>
          <span className="font-figure font-medium text-ink-primary tabular-nums">
            赔率 {ratio}
          </span>
        </div>
        <time className="font-figure text-ink-muted tabular-nums">
          {item.createdAt.slice(0, 16).replace("T", " ")}
        </time>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-primary">{item.summary}</p>
    </article>
  );
}

export function RevisionTimeline({
  revisions,
  currency,
}: {
  revisions: readonly ThesisRevision[];
  currency: string;
}) {
  const [diffOpen, setDiffOpen] = useState(false);
  const withSnapshots = revisions.filter(
    (r): r is ThesisRevision & { snapshot: RevisionSnapshot } => Boolean(r.snapshot),
  );

  if (revisions.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-ink-secondary">
          暂无演进快照。每次保存研究步骤、校准现价或签署纪律卡，都会自动沉淀不可篡改的版本轨迹。
        </p>
      </Card>
    );
  }

  return (
    <Card className="px-6 py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
          <IconHistory size={14} stroke={1.5} />
          <span>跨季度研究演进日志</span>
        </span>
        <div className="flex items-center gap-3">
          {withSnapshots.length >= 2 ? (
            <Button variant="outline" size="sm" onClick={() => setDiffOpen((v) => !v)}>
              <IconGitCompare size={13} stroke={1.5} />
              <span>{diffOpen ? "收起演进 Diff" : "对比认知演进 Diff"}</span>
            </Button>
          ) : null}
          <span className="font-figure tabular-nums">共 {revisions.length} 条记录</span>
        </div>
      </div>
      {diffOpen && withSnapshots.length >= 2 ? (
        <CognitiveDiffPanel snapshots={withSnapshots} currency={currency} />
      ) : null}
      <div className="divide-y divide-hairline">
        {revisions.map((item) => (
          <RevisionRow key={item.id} item={item} currency={currency} />
        ))}
      </div>
    </Card>
  );
}
