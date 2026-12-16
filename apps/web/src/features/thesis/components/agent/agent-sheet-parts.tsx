"use client";

import { Button, cn, KanonMark } from "@kanon/ui";
import {
  IconAlertTriangle,
  IconPlayerPlay,
  IconPlayerStop,
  IconRefresh,
  IconSend,
  IconSparkles,
} from "@tabler/icons-react";

export function AskSubmitAction(p: { asking: boolean; ready: boolean; onCancel?: () => void }) {
  if (p.asking && p.onCancel) {
    return (
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={p.onCancel}
        className="h-8 shrink-0 rounded-item px-3"
      >
        取消
      </Button>
    );
  }
  return (
    <Button
      type="submit"
      variant={p.ready ? "primary" : "titanium"}
      size="xs"
      loading={p.asking}
      disabled={!p.ready}
      className="h-8 shrink-0 rounded-item px-3.5"
    >
      {!p.asking ? <IconSend size={13} stroke={1.5} /> : null}
      <span>质询</span>
    </Button>
  );
}

export function AskErrorAlert({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-control border border-status-fail/25 bg-status-fail-soft/75 px-3 py-2 text-xs text-status-fail"
    >
      {error}
    </p>
  );
}

export function AgentEmptyState({
  canWrite = true,
  onRun,
}: {
  canWrite?: boolean;
  onRun: () => Promise<void>;
}) {
  return (
    <div className="kanon-surface-specular flex min-h-[340px] flex-col items-center justify-center rounded-panel border border-hairline bg-surface px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-pill border border-hairline bg-canvas shadow-button">
        <KanonMark size={20} accent />
      </div>
      <h3 className="mt-5 text-base font-semibold tracking-[-0.015em] text-ink-primary">
        投委会深度审计
      </h3>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-secondary">
        交叉核验财务法证、隐含预期与多空分歧，生成可一键写入的修订提案。
      </p>
      {canWrite ? (
        <div className="mt-6">
          <Button variant="primary" size="md" onClick={() => void onRun()}>
            <IconPlayerPlay size={14} stroke={1.5} />
            <span>开始审计</span>
          </Button>
        </div>
      ) : (
        <p className="mt-5 text-xs text-ink-muted">当前为只读权限，仅可查看历史审计记录</p>
      )}
    </div>
  );
}

export function AgentRunErrorBanner({
  error,
  canWrite = true,
  onRetry,
}: {
  error: string | null;
  canWrite?: boolean;
  onRetry: () => Promise<void>;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-status-fail/30 bg-status-fail-soft/75 px-4 py-2.5 text-xs text-status-fail"
    >
      <div className="flex min-w-0 items-center gap-2">
        <IconAlertTriangle size={14} stroke={1.5} className="shrink-0" />
        <span>{error}</span>
      </div>
      {canWrite ? (
        <Button variant="outline" size="xs" onClick={() => void onRetry()}>
          <IconRefresh size={13} stroke={1.5} />
          <span>重试</span>
        </Button>
      ) : null}
    </div>
  );
}

export function AgentSheetFooter(p: {
  running: boolean;
  hasRun: boolean;
  canWrite?: boolean;
  expanded: boolean;
  onRun: () => Promise<void>;
  onStop: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2",
        p.expanded && "mx-auto max-w-[1200px]",
      )}
    >
      {p.running ? (
        <Button variant="outline" size="sm" onClick={p.onStop}>
          <IconPlayerStop size={14} stroke={1.5} />
          <span>停止审计</span>
        </Button>
      ) : p.hasRun && p.canWrite !== false ? (
        <Button variant="titanium" size="sm" onClick={() => void p.onRun()}>
          <IconSparkles size={14} stroke={1.5} />
          <span>重新审计</span>
        </Button>
      ) : (
        <span aria-hidden="true" />
      )}
      <Button variant="outline" size="sm" onClick={p.onClose}>
        关闭
      </Button>
    </div>
  );
}
