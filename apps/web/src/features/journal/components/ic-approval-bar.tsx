"use client";

import { Badge, Button, Card, Input, Tooltip } from "@kanon/ui";
import { IconCheck, IconShieldCheck, IconX } from "@tabler/icons-react";
import { useState } from "react";
import type { IcApprovalRow } from "../lib/forecasts-ic-api";

const IC_STATE_LABEL: Record<IcApprovalRow["state"], string> = {
  draft: "草稿",
  in_review: "审阅中",
  approved: "已批准",
  rejected: "已驳回",
  archived: "已归档",
};

function resolveIcBadge(latest: IcApprovalRow | undefined, isPersonal: boolean) {
  if (!latest) return null;
  const label =
    isPersonal && latest.state === "approved" ? "自审通过" : IC_STATE_LABEL[latest.state];
  const variant =
    latest.state === "approved"
      ? ("pass" as const)
      : latest.state === "rejected"
        ? ("warn" as const)
        : ("titanium" as const);
  return { label, variant };
}

function buildIcMetaLine(latest: IcApprovalRow | undefined, isPersonal: boolean): string | null {
  if (!latest) return null;
  const datePart = (latest.updatedAt ?? latest.createdAt).slice(0, 10);
  const notePart = latest.decisionNote ? ` · ${latest.decisionNote}` : "";
  return `${isPersonal ? "个人自审" : "团队 IC"} · ${datePart}${notePart}`;
}

function IcRejectForm({
  busy,
  onConfirm,
  onCancel,
}: {
  busy: boolean;
  onConfirm: (note: string) => void;
  onCancel: () => void;
}) {
  const [note, setNote] = useState("");
  const submit = () => {
    if (note.trim() && !busy) onConfirm(note);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        aria-label="填写驳回理由"
        placeholder="填写驳回理由"
        className="h-8 w-48 text-xs"
      />
      <Button type="submit" variant="outline" size="sm" loading={busy} disabled={!note.trim()}>
        <span>确认驳回</span>
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
        <span>取消</span>
      </Button>
    </form>
  );
}

function IcDecisionControls({
  approvalId,
  isPersonal,
  busy,
  onDecide,
}: {
  approvalId: string;
  isPersonal: boolean;
  busy: boolean;
  onDecide: (id: string, decision: "approved" | "rejected" | "archived", note?: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  if (rejecting) {
    return (
      <IcRejectForm
        busy={busy}
        onCancel={() => setRejecting(false)}
        onConfirm={(note) => {
          onDecide(approvalId, "rejected", note);
          setRejecting(false);
        }}
      />
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => onDecide(approvalId, "archived", isPersonal ? "撤回重提" : "归档撤回")}
      >
        <span>{isPersonal ? "撤回" : "撤回/归档"}</span>
      </Button>
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => setRejecting(true)}>
        <IconX size={14} stroke={1.5} />
        <span>驳回</span>
      </Button>
      <Button
        variant="primary"
        size="sm"
        loading={busy}
        onClick={() => onDecide(approvalId, "approved")}
      >
        <IconCheck size={14} stroke={1.5} />
        <span>批准</span>
      </Button>
    </div>
  );
}

function IcApprovalMeta({ latest, isPersonal }: { latest?: IcApprovalRow; isPersonal: boolean }) {
  const badge = resolveIcBadge(latest, isPersonal);
  const metaLine = buildIcMetaLine(latest, isPersonal);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <IconShieldCheck size={16} stroke={1.5} className="text-ink-muted" />
        <span className="text-sm font-semibold text-ink-primary">
          {isPersonal ? "备忘录自审" : "投委会审批"}
        </span>
        {badge ? <Badge variant={badge.variant}>{badge.label}</Badge> : null}
        {latest?.snapshotHash ? (
          <Tooltip
            variant="glass"
            content={
              <span className="font-figure text-xs tabular-nums">
                快照校验摘要：{latest.snapshotHash.slice(0, 16)}
              </span>
            }
          >
            <span className="cursor-default rounded-pill border border-hairline bg-canvas/55 px-2 py-0.5 text-xs text-ink-muted">
              快照已锚定
            </span>
          </Tooltip>
        ) : null}
      </div>
      {metaLine ? (
        <div className="font-figure text-xs text-ink-muted tabular-nums">{metaLine}</div>
      ) : null}
    </div>
  );
}

export function IcApprovalBar({
  latest,
  busy,
  onSubmit,
  onDecide,
}: {
  latest?: IcApprovalRow;
  busy: boolean;
  onSubmit: () => void;
  onDecide: (id: string, decision: "approved" | "rejected" | "archived", note?: string) => void;
}) {
  const isPersonal = !latest?.orgId;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
      <IcApprovalMeta latest={latest} isPersonal={isPersonal} />
      <div className="flex items-center gap-2">
        {latest?.state === "in_review" ? (
          <IcDecisionControls
            approvalId={latest.id}
            isPersonal={isPersonal}
            busy={busy}
            onDecide={onDecide}
          />
        ) : (
          <Button variant="outline" size="sm" loading={busy} onClick={onSubmit}>
            <span>提交审批</span>
          </Button>
        )}
      </div>
    </Card>
  );
}
