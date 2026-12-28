"use client";

import type { FilingRedlineResponse, RedlineChange, RedlineSection } from "@kanon/core";
import { Badge, Button, ButtonGroup, ButtonGroupItem } from "@kanon/ui";
import { useEffect, useState } from "react";
import { describePendingTimeout, pollUntilSettled } from "@/shared/lib/network/poll-until-settled";
import { fetchFilingRedline } from "../../lib/redline-api";
import { FilingRedlineChangeRow } from "./filing-redline-change-row";

function resolveSectionTabs(form?: string): ReadonlyArray<{ id: RedlineSection; label: string }> {
  const upper = (form ?? "").toUpperCase();
  if (upper.startsWith("20-F")) {
    return [
      { id: "risk_factors", label: "风险因素 · 3.D" },
      { id: "mda", label: "经营回顾 · 5" },
    ];
  }
  if (upper.startsWith("10-Q")) {
    return [
      { id: "risk_factors", label: "风险因素 · 1A" },
      { id: "mda", label: "经营讨论 · 2" },
    ];
  }
  return [
    { id: "risk_factors", label: "风险因素 · 1A" },
    { id: "mda", label: "经营讨论 · 7" },
  ];
}

const EMPTY_STATUS_LABELS: Record<
  Exclude<FilingRedlineResponse["status"], "ready" | "pending">,
  string
> = {
  no_comparable: "暂无同口径可比往期申报",
  section_missing: "该申报未识别到对应章节正文",
  too_large: "原文体积超出在线比对上限",
  failed: "跨期对照构建失败",
};

function useRedlineQuery(ticker: string, section: RedlineSection, current?: string) {
  const [data, setData] = useState<FilingRedlineResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void attempt;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    setTimedOut(false);
    void pollUntilSettled({
      fetchOnce: () => fetchFilingRedline({ ticker, section, current, signal: ctrl.signal }),
      isPending: (value) => value.status === "pending",
      signal: ctrl.signal,
      onProgress: setData,
    }).then((outcome) => {
      if (!outcome) return;
      if (outcome.kind === "failed") setError(outcome.error);
      setTimedOut(outcome.kind === "timeout");
      setLoading(false);
    });
    return () => ctrl.abort();
  }, [ticker, section, current, attempt]);

  return { data, error, loading, timedOut, retry: () => setAttempt((n) => n + 1) };
}

function RedlineToolbar(p: {
  form?: string;
  section: RedlineSection;
  numbersOnlyCount: number;
  showNumbersOnly: boolean;
  onSection: (s: RedlineSection) => void;
  onToggleNumbers: () => void;
}) {
  const tabs = resolveSectionTabs(p.form);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <ButtonGroup ariaLabel="跨期对照章节">
        {tabs.map((tab) => (
          <ButtonGroupItem
            key={tab.id}
            size="sm"
            selected={p.section === tab.id}
            onClick={() => p.onSection(tab.id)}
          >
            {tab.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      {p.numbersOnlyCount > 0 ? (
        <button
          type="button"
          onClick={p.onToggleNumbers}
          className="cursor-pointer font-figure text-xs text-ink-muted tabular-nums transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          {p.showNumbersOnly ? "隐藏纯数字变动" : `含纯数字变动 (${p.numbersOnlyCount})`}
        </button>
      ) : null}
    </div>
  );
}

function RedlineBody(p: {
  data: FilingRedlineResponse | null;
  loading: boolean;
  timedOut: boolean;
  onRetry: () => void;
  changes: readonly RedlineChange[];
  onClipSnippet?: (snippet: string) => void;
}) {
  if (p.timedOut) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <p className="text-xs text-ink-muted">{describePendingTimeout("跨期对照")}</p>
        <Button variant="outline" size="xs" onClick={p.onRetry}>
          重试
        </Button>
      </div>
    );
  }
  if (p.loading || p.data?.status === "pending") {
    return (
      <div className="space-y-2 py-2">
        <div className="kanon-shimmer h-12 rounded-control" />
        <div className="kanon-shimmer h-12 rounded-control" />
      </div>
    );
  }
  if (p.data && p.data.status !== "ready") {
    return <p className="text-xs text-ink-muted">{EMPTY_STATUS_LABELS[p.data.status]}</p>;
  }
  if (p.changes.length === 0) {
    return <p className="text-xs text-ink-muted">两期正文未发现实质性措辞变动。</p>;
  }
  return (
    <div className="kanon-scroll-thin max-h-72 overflow-y-auto pr-1">
      {p.changes.map((change) => (
        <FilingRedlineChangeRow key={change.id} change={change} onClip={p.onClipSnippet} />
      ))}
    </div>
  );
}

function RedlineComparisonMeta({ data }: { data: FilingRedlineResponse | null }) {
  if (!data?.current || !data.previous) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 font-figure tabular-nums text-xs text-ink-muted">
      <span>
        {data.current.form} ({data.current.filedAt}) 对比 {data.previous.form} (
        {data.previous.filedAt})
      </span>
      {data.stats ? (
        <Badge variant="titanium">
          +{data.stats.added} / -{data.stats.removed} / ~{data.stats.modified}
        </Badge>
      ) : null}
    </div>
  );
}

export function FilingRedlineView({
  ticker,
  currentAccession,
  onClipSnippet,
}: {
  ticker: string;
  currentAccession?: string;
  onClipSnippet?: (snippet: string) => void;
}) {
  const [section, setSection] = useState<RedlineSection>("risk_factors");
  const [showNumbersOnly, setShowNumbersOnly] = useState(false);
  const { data, error, loading, timedOut, retry } = useRedlineQuery(
    ticker,
    section,
    currentAccession,
  );
  const visibleChanges = (data?.changes ?? []).filter(
    (c) => showNumbersOnly || c.kind !== "numbers_only",
  );
  return (
    <div className="space-y-3 border-t border-hairline pt-3">
      <RedlineToolbar
        form={data?.current?.form}
        section={section}
        numbersOnlyCount={data?.stats?.numbersOnly ?? 0}
        showNumbersOnly={showNumbersOnly}
        onSection={setSection}
        onToggleNumbers={() => setShowNumbersOnly((v) => !v)}
      />
      <RedlineComparisonMeta data={data} />
      {error ? <p className="text-xs text-status-fail">{error}</p> : null}
      <RedlineBody
        data={data}
        loading={loading}
        timedOut={timedOut}
        onRetry={retry}
        changes={visibleChanges}
        onClipSnippet={onClipSnippet}
      />
    </div>
  );
}
