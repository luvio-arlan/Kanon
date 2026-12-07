"use client";

import {
  type DisciplineDecisionRequest,
  isDecisionEligibleKind,
  type LedgerPrefill,
} from "@kanon/core";
import { Button, Input } from "@kanon/ui";
import { useState } from "react";
import { toast } from "sonner";
import { apiRecordDisciplineDecision, type InboxItemRow } from "../../lib/inbox-ledger-api";

type Decision = NonNullable<InboxItemRow["decision"]>;

function DecisionStamp({ decision }: { decision: Decision }) {
  const label = decision.decision === "executed" ? "已执行" : `已忽略 · ${decision.reason}`;
  return <div className="font-mono text-xs text-ink-muted">{label}</div>;
}

function DismissReasonField({
  busy,
  onConfirm,
}: {
  busy: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const ready = reason.trim().length > 0;
  return (
    <div className="flex items-center gap-1.5">
      <Input
        autoFocus
        value={reason}
        maxLength={500}
        placeholder="理由"
        aria-label="忽略理由"
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && ready && onConfirm(reason.trim())}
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

/**
 * WP3 decision loop on one discipline alert: 「已执行」 opens the prefilled ledger form (the order itself
 * stays at the user's broker), 「忽略」 requires a reason. Both are append-only once recorded.
 */
export function InboxDecisionActions({
  item,
  onDecided,
}: {
  item: InboxItemRow;
  onDecided: (prefill: LedgerPrefill | null) => void;
}) {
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
  if (dismissing) {
    return (
      <DismissReasonField
        busy={busy}
        onConfirm={(reason) => void submit({ inboxItemId: item.id, decision: "dismissed", reason })}
      />
    );
  }
  return (
    <div className="flex gap-1.5">
      <Button
        variant="outline"
        size="xs"
        loading={busy}
        onClick={() => void submit({ inboxItemId: item.id, decision: "executed" })}
      >
        <span>已执行</span>
      </Button>
      <Button variant="ghost" size="xs" onClick={() => setDismissing(true)}>
        <span>忽略</span>
      </Button>
    </div>
  );
}
