"use client";

import type { LedgerPrefill } from "@kanon/core";
import { Button, Sheet, Tooltip } from "@kanon/ui";
import { IconCalendar, IconCheck, IconChecks } from "@tabler/icons-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CompanyMark } from "@/shared/components/company/company-mark";
import { formatAge, isOlderThan, STALE_ALERT_MS } from "@/shared/lib/format-age";
import {
  type AlertRuleRow,
  apiLoadInbox,
  apiMarkAllInboxRead,
  apiMarkInboxRead,
  apiRotateCalendarToken,
  apiUpsertAlertRule,
  type InboxItemRow,
} from "../../lib/inbox-ledger-api";
import { InboxDecisionActions } from "./inbox-decision-actions";
import { AlertRulesStrip } from "./inbox-rules-strip";

function severityRailClass(severity: InboxItemRow["severity"]): string {
  if (severity === "critical") return "border-l-2 border-l-status-fail";
  if (severity === "warn") return "border-l-2 border-l-status-warn";
  return "border-l-2 border-l-hairline";
}

function InboxAge({ createdAt }: { createdAt: string }) {
  const age = formatAge(createdAt);
  if (!age) return null;
  const stale = isOlderThan(createdAt, STALE_ALERT_MS);
  return (
    <span className="shrink-0 font-figure text-xs font-normal text-ink-muted tabular-nums">
      {age}
      {stale ? " · 价格可能已变化" : ""}
    </span>
  );
}

function InboxRowCard(p: {
  item: InboxItemRow;
  ticker?: string;
  onMarkRead: (id: string) => void;
  onDecided: (prefill: LedgerPrefill | null) => void;
}) {
  const { item } = p;
  return (
    <div
      className={`flex items-start justify-between gap-3 p-4 text-xs transition-colors duration-150 ease-[var(--ease-kanon)] hover:bg-canvas/45 ${severityRailClass(item.severity)}`}
    >
      {p.ticker ? <CompanyMark ticker={p.ticker} size={28} /> : null}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div
          className={`flex items-baseline gap-2 text-sm text-ink-primary ${item.readAt ? "font-medium" : "font-semibold"}`}
        >
          {!item.readAt ? (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 self-center rounded-pill bg-accent-coral"
            />
          ) : null}
          <span className="min-w-0 flex-1">{item.title}</span>
          <InboxAge createdAt={item.createdAt} />
        </div>
        <p className="whitespace-pre-line leading-relaxed text-ink-secondary">{item.body}</p>
        <InboxDecisionActions item={item} onDecided={p.onDecided} />
      </div>
      {!item.readAt ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="标为已读"
          onClick={() => p.onMarkRead(item.id)}
        >
          <IconCheck size={14} stroke={1.5} />
        </Button>
      ) : null}
    </div>
  );
}

function InboxItemList(p: {
  items: readonly InboxItemRow[];
  tickerByThesisId?: ReadonlyMap<string, string>;
  loading: boolean;
  onMarkRead: (id: string) => void;
  onDecided: (prefill: LedgerPrefill | null) => void;
}) {
  if (p.loading && p.items.length === 0) {
    return (
      <div className="space-y-2">
        <div className="kanon-shimmer h-20 rounded-panel border border-hairline" />
        <div className="kanon-shimmer h-20 rounded-panel border border-hairline" />
      </div>
    );
  }
  if (p.items.length === 0) {
    return (
      <div className="rounded-panel border border-hairline bg-canvas/40 py-10 text-center text-xs text-ink-muted">
        暂无待处理的 8-K 警示或研究提醒。
      </div>
    );
  }
  return (
    <div className="kanon-surface-specular divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface">
      {p.items.map((item) => (
        <InboxRowCard
          key={item.id}
          item={item}
          ticker={item.thesisId ? p.tickerByThesisId?.get(item.thesisId) : undefined}
          onMarkRead={p.onMarkRead}
          onDecided={p.onDecided}
        />
      ))}
    </div>
  );
}

function InboxHeaderBar({
  unreadCount,
  onMarkAll,
  onRotateCal,
}: {
  unreadCount: number;
  onMarkAll: () => void;
  onRotateCal: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="font-figure text-xs text-ink-muted tabular-nums">
        {unreadCount > 0 ? `${unreadCount} 条未读` : "全部已读"}
      </div>
      <div className="flex items-center gap-1.5">
        {unreadCount > 0 ? (
          <Button variant="ghost" size="sm" onClick={onMarkAll}>
            <IconChecks size={14} stroke={1.5} />
            <span>全部已读</span>
          </Button>
        ) : null}
        <Tooltip content="生成新的日历订阅链接并复制，可在日历应用中订阅提醒">
          <Button variant="ghost" size="sm" onClick={onRotateCal}>
            <IconCalendar size={14} stroke={1.5} />
            <span>复制日历订阅</span>
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}

function useInboxData(open: boolean) {
  const [items, setItems] = useState<InboxItemRow[]>([]);
  const [rules, setRules] = useState<AlertRuleRow[]>([]);
  const [loading, setLoading] = useState(false);
  const reload = useCallback(() => {
    if (!open) return;
    setLoading(true);
    void apiLoadInbox()
      .then((d) => {
        setItems(d.items);
        setRules(d.rules);
      })
      .finally(() => setLoading(false));
  }, [open]);
  useEffect(() => reload(), [reload]);
  const toggleRule = async (existing: AlertRuleRow) => {
    const ok = await apiUpsertAlertRule({
      thesisId: existing.thesisId ?? undefined,
      kind: existing.kind,
      enabled: !existing.enabled,
      configJson: existing.configJson ?? {},
    });
    if (!ok) return void toast.error("更新规则失败");
    reload();
  };
  return { items, rules, loading, reload, toggleRule };
}

export function ResearchInboxSheet({
  open,
  tickerByThesisId,
  onClose,
  onExecuted,
}: {
  open: boolean;
  tickerByThesisId?: ReadonlyMap<string, string>;
  onClose: () => void;
  onExecuted: (prefill: LedgerPrefill) => void;
}) {
  const { items, rules, loading, reload, toggleRule } = useInboxData(open);

  async function copyRotatedCalendarUrl() {
    const token = await apiRotateCalendarToken();
    if (!token) return void toast.error("签发订阅地址失败");
    await navigator.clipboard.writeText(`${window.location.origin}/api/calendar/${token}.ics`);
    toast.success("已签发并复制新的 .ics 订阅地址");
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="研究收件箱" size="md">
      <div className="space-y-5">
        <InboxHeaderBar
          unreadCount={items.filter((i) => !i.readAt).length}
          onMarkAll={() => void apiMarkAllInboxRead().then(reload)}
          onRotateCal={() => void copyRotatedCalendarUrl()}
        />
        <InboxItemList
          items={items}
          tickerByThesisId={tickerByThesisId}
          loading={loading}
          onMarkRead={(id) => void apiMarkInboxRead(id).then(reload)}
          onDecided={(prefill) => (prefill ? onExecuted(prefill) : reload())}
        />
        <AlertRulesStrip
          rules={rules}
          tickerByThesisId={tickerByThesisId}
          onToggleRule={(r) => void toggleRule(r)}
        />
      </div>
    </Sheet>
  );
}
