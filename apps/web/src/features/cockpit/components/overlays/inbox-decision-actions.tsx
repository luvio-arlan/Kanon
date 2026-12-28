"use client";

import {
  type DisciplineDecisionRequest,
  isDecisionEligibleKind,
  type LedgerPrefill,
} from "@kanon/core";
import { Button, Input, Tooltip } from "@kanon/ui";
import { useState } from "react";
import { toast } from "sonner";
import { apiRecordDisciplineDecision, type InboxItemRow } from "../../lib/inbox-ledger-api";

type Decision = NonNullable<InboxItemRow["decision"]>;

function DecisionStamp({ decision }: { decision: Decision }) {
  const label = decision.decision === "executed" ? "已执行" : `已忽略 · ${decision.reason}`;
  const time = new Date(decision.createdAt);
  const text = <span className="block max-w-56 truncate">{label}</span>;
  return (
    <div className="min-w-0 text-xs text-ink-muted">
      {label.length > 22 ? (
        <Tooltip content={<span className="break-all">{label}</span>}>
          <button type="button" className="text-left">
            {text}
          </button>
        </Tooltip>
      ) : (
        text
      )}
      <time className="block font-figure tabular-nums" dateTime={decision.createdAt}>
        {Number.isFinite(time.getTime())
          ? time.toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short" })
          : "— 未记录时间"}
      </time>
    </div>
  );
}

function DismissReasonField({
  busy,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const ready = reason.trim().length > 0;
  return (
    <div className="flex items-center gap-1.5 pt-1">
      <Input
        autoFocus
        value={reason}
        maxLength={500}
        placeholder="理由"
        aria-label="忽略理由"
        className="h-8 text-xs"
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.repeat || busy) return;
          if (e.key === "Enter" && ready) {
            e.preventDefault();
            onConfirm(reason.trim());
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
      />
      <Button
        variant="outline"
        size="xs"
        disabled={!ready}
        loading={busy}
        onClick={() => onConfirm(reason.trim())}
      >
        <span>忽略</span>
      </Button>
    </div>
  );
}

export function InboxDecisionActions({
  item,
  onDecided,
}: {
  item: InboxItemRow;
  onDecided: (prefill: LedgerPrefill | null) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [busy, setBusy] = useState(false);
  if (item.decision) return <DecisionStamp decision={item.decision} />;
  if (!isDecisionEligibleKind(item.kind)) return null;
  const submit = async (input: DisciplineDecisionRequest) => {
    setBusy(true);
    const res = await apiRecordDisciplineDecision(input);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    onDecided(res.prefill);
  };
  if (confirming)
    return (
      <ConfirmExecution
        busy={busy}
        onConfirm={() => void submit({ inboxItemId: item.id, decision: "executed" })}
        onCancel={() => setConfirming(false)}
      />
    );
  if (dismissing) {
    return (
      <DismissReasonField
        busy={busy}
        onCancel={() => setDismissing(false)}
        onConfirm={(reason) => void submit({ inboxItemId: item.id, decision: "dismissed", reason })}
      />
    );
  }
  return (
    <div className="flex gap-1.5">
      <Tooltip content="已在券商自行完成该操作（KANON 不下单）">
        <Button variant="outline" size="xs" loading={busy} onClick={() => setConfirming(true)}>
          <span>已执行</span>
        </Button>
      </Tooltip>
      <Button variant="ghost" size="xs" onClick={() => setDismissing(true)}>
        <span>忽略</span>
      </Button>
    </div>
  );
}
function ConfirmExecution({
  busy,
  onConfirm,
  onCancel,
}: {
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex gap-1.5">
      <Button variant="outline" size="xs" loading={busy} onClick={onConfirm}>
        确认已执行
      </Button>
      <Button variant="ghost" size="xs" disabled={busy} onClick={onCancel}>
        取消
      </Button>
    </div>
  );
}
