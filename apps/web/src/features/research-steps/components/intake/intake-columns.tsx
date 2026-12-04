"use client";

import type { IntakeAdoptTarget, IntakeCandidate, IntakeDocument } from "@kanon/core";
import {
  ActionMenu,
  type ActionMenuItem,
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupItem,
  cn,
} from "@kanon/ui";
import { IconCheck, IconChevronDown, IconX } from "@tabler/icons-react";
import type { ReactNode } from "react";
import {
  formatIntakeCandidateValue,
  formatIntakeLocation,
  INTAKE_BASIS_LABELS,
  INTAKE_METRIC_LABELS,
  INTAKE_STATUS_META,
  INTAKE_TARGET_LABELS,
  INTAKE_TARGET_OPTIONS,
} from "./intake-formatters";

function ColumnFrame(p: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[260px] flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-hairline px-5 py-2.5">
        <span className="text-xs font-semibold text-ink-secondary">{p.title}</span>
        {p.right}
      </div>
      {p.children}
    </div>
  );
}

function SourceDocBody(p: { doc: IntakeDocument; cand: IntakeCandidate | null }) {
  return (
    <div className="flex-1 space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="mono">{p.doc.docVersion}</Badge>
        <Badge variant="mono">{p.doc.pageCount} 页</Badge>
        <Badge variant={p.doc.authorized ? "pass" : "default"}>
          {p.doc.authorized ? "已授权" : "仅本地"}
        </Badge>
      </div>
      {p.cand ? (
        <div className="space-y-1.5 rounded-item border border-accent-coral/25 bg-accent-coral-soft/40 p-3">
          <div className="font-mono text-xs text-accent-coral tabular-nums">
            {formatIntakeLocation(p.cand)}
          </div>
          <p className="text-xs leading-relaxed text-ink-primary">“{p.cand.quote}”</p>
        </div>
      ) : null}
      <div className="kanon-scroll-thin max-h-[200px] overflow-y-auto whitespace-pre-wrap rounded-item border border-hairline bg-canvas/50 p-3 font-mono text-xs leading-relaxed text-ink-secondary">
        {p.doc.excerpt || "无可提取文本摘要"}
      </div>
    </div>
  );
}

export function IntakeSourceColumn(p: {
  documents: readonly IntakeDocument[];
  activeDoc: IntakeDocument | null;
  selectedCandidate: IntakeCandidate | null;
  onSelectDoc: (docId: string) => void;
}) {
  const items: ActionMenuItem[] = p.documents.map((d) => ({
    id: d.id,
    label: d.title,
    description: `${d.docVersion} · ${d.pageCount} 页`,
    selected: d.id === p.activeDoc?.id,
    onSelect: () => p.onSelectDoc(d.id),
  }));
  const picker = p.activeDoc ? (
    <ActionMenu
      ariaLabel="切换核验文档"
      items={items}
      placement="bottom end"
      triggerClassName="h-7 max-w-[200px] px-2.5 text-xs"
      trigger={
        <>
          <span className="truncate">{p.activeDoc.title}</span>
          <IconChevronDown size={13} stroke={1.5} className="kanon-chevron shrink-0" />
        </>
      }
    />
  ) : null;
  return (
    <ColumnFrame title="原文" right={picker}>
      {p.activeDoc ? (
        <SourceDocBody doc={p.activeDoc} cand={p.selectedCandidate} />
      ) : (
        <p className="p-5 text-xs text-ink-muted">暂未导入核验文档。</p>
      )}
    </ColumnFrame>
  );
}

export function IntakeCandidatesColumn(p: {
  candidates: readonly IntakeCandidate[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const badge = (
    <span className="font-mono text-xs text-ink-muted tabular-nums">{p.candidates.length} 条</span>
  );
  return (
    <ColumnFrame title="候选差异" right={badge}>
      {p.candidates.length > 0 ? (
        <div className="kanon-scroll-thin max-h-[340px] flex-1 divide-y divide-hairline overflow-y-auto">
          {p.candidates.map((cand) => (
            <button
              key={cand.id}
              type="button"
              aria-pressed={cand.id === p.selectedId}
              onClick={() => p.onSelect(cand.id)}
              className={cn(
                "block w-full cursor-pointer px-5 py-3 text-left transition-colors",
                cand.id === p.selectedId ? "bg-titanium/70" : "hover:bg-canvas/60",
              )}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-ink-primary">
                  {INTAKE_METRIC_LABELS[cand.metric]}
                </span>
                <span className="shrink-0 font-mono font-semibold text-ink-primary tabular-nums">
                  {formatIntakeCandidateValue(cand)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge variant="mono">{cand.period}</Badge>
                <Badge variant="default">{INTAKE_BASIS_LABELS[cand.basis]}</Badge>
                <Badge variant={INTAKE_STATUS_META[cand.status].variant}>
                  {INTAKE_STATUS_META[cand.status].label}
                </Badge>
              </div>
              {cand.status === "ambiguous" && cand.reason ? (
                <p className="mt-1.5 text-xs leading-snug text-status-warn">{cand.reason}</p>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <p className="p-5 text-xs text-ink-muted">当前文档暂无候选条目。</p>
      )}
    </ColumnFrame>
  );
}

interface IntakeAdoptProps {
  target: IntakeAdoptTarget;
  busy: boolean;
  onTargetChange: (next: IntakeAdoptTarget) => void;
}

function ReadyActionControls(p: IntakeAdoptProps & { onAdopt: () => void; onReject: () => void }) {
  return (
    <div className="space-y-3">
      <ButtonGroup ariaLabel="选择采纳目标" className="w-full" equalWidth>
        {INTAKE_TARGET_OPTIONS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            size="sm"
            selected={p.target === opt.id}
            onClick={() => p.onTargetChange(opt.id)}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <div className="flex items-center gap-2">
        <Button variant="primary" size="sm" loading={p.busy} onClick={p.onAdopt} className="flex-1">
          {!p.busy ? <IconCheck size={14} stroke={1.5} /> : null}
          <span>确认采纳</span>
        </Button>
        <Button variant="outline" size="sm" disabled={p.busy} onClick={p.onReject}>
          <IconX size={14} stroke={1.5} />
          <span>忽略</span>
        </Button>
      </div>
    </div>
  );
}

function CandidateActionPanel(
  p: IntakeAdoptProps & { cand: IntakeCandidate; onAdopt: () => void; onReject: () => void },
) {
  if (p.cand.status === "ready") return <ReadyActionControls {...p} />;
  if (p.cand.status === "ambiguous") {
    return (
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-status-warn">
          {p.cand.reason || "该候选存在口径或单位歧义，已禁止直接采纳，请先人工核对原文。"}
        </p>
        <Button variant="outline" size="sm" disabled={p.busy} onClick={p.onReject}>
          <IconX size={14} stroke={1.5} />
          <span>忽略</span>
        </Button>
      </div>
    );
  }
  if (p.cand.status !== "adopted")
    return <p className="text-xs text-ink-muted">该候选条目已忽略。</p>;
  return (
    <div className="flex items-center gap-2 text-xs text-ink-secondary">
      <Badge variant="titanium">已采纳</Badge>
      <span>{p.cand.adoptedTarget ? INTAKE_TARGET_LABELS[p.cand.adoptedTarget] : "已归档"}</span>
    </div>
  );
}

export function IntakeAdoptColumn(
  p: IntakeAdoptProps & {
    candidate: IntakeCandidate | null;
    onAdopt: (candidateId: string, target: IntakeAdoptTarget) => void;
    onReject: (candidateId: string) => void;
  },
) {
  const c = p.candidate;
  return (
    <ColumnFrame title="采纳">
      {c ? (
        <div className="flex-1 space-y-4 p-5">
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink-primary">
              <span>{INTAKE_METRIC_LABELS[c.metric]}</span>
              <span className="font-mono tabular-nums">{formatIntakeCandidateValue(c)}</span>
            </div>
            <div className="font-mono text-xs text-ink-muted tabular-nums">
              {c.period} · {INTAKE_BASIS_LABELS[c.basis]} · P.{c.page}
            </div>
            <div className="truncate text-xs text-ink-secondary">{c.tableOrRow}</div>
          </div>
          <CandidateActionPanel
            cand={c}
            target={p.target}
            busy={p.busy}
            onTargetChange={p.onTargetChange}
            onAdopt={() => p.onAdopt(c.id, p.target)}
            onReject={() => p.onReject(c.id)}
          />
        </div>
      ) : (
        <p className="p-5 text-xs text-ink-muted">选择中间栏候选条目后可执行采纳或忽略。</p>
      )}
    </ColumnFrame>
  );
}
