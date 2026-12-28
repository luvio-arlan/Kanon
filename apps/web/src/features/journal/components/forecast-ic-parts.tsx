"use client";

import { Badge, Button, Input, Tooltip } from "@kanon/ui";
import { useState } from "react";
import { localDayShiftedByYears, localToday } from "@/shared/lib/input-values";
import type { ForecastRow } from "../lib/forecasts-ic-api";

function defaultResolveByDate(): string {
  return localDayShiftedByYears(1);
}

function ForecastResolveActions({
  row,
  isDue,
  confirmEarly,
  onToggleEarly,
  onResolve,
}: {
  row: ForecastRow;
  isDue: boolean;
  confirmEarly: boolean;
  onToggleEarly: (v: boolean) => void;
  onResolve: (id: string, idx: number) => void;
}) {
  if (row.outcomeJson) {
    return (
      <Badge variant={row.outcomeJson.outcomeIndex === 0 ? "pass" : "warn"}>
        {row.outcomeJson.outcomeIndex === 0 ? "已兑现" : "未兑现"}
      </Badge>
    );
  }
  if (!isDue && !confirmEarly) {
    return (
      <Button variant="ghost" size="sm" onClick={() => onToggleEarly(true)}>
        <span>提前结算</span>
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-ink-muted">结算后不可撤销</span>
      <Button variant="outline" size="sm" onClick={() => onResolve(row.id, 0)}>
        <span>兑现</span>
      </Button>
      <Button variant="ghost" size="sm" onClick={() => onResolve(row.id, 1)}>
        <span>证伪</span>
      </Button>
      {!isDue ? (
        <Button variant="ghost" size="sm" onClick={() => onToggleEarly(false)}>
          <span>取消</span>
        </Button>
      ) : null}
    </div>
  );
}

export function ForecastRowCard({
  row,
  onResolve,
}: {
  row: ForecastRow;
  onResolve: (id: string, idx: number) => void;
}) {
  const [confirmEarly, setConfirmEarly] = useState(false);
  const yesPct = Math.round((row.probabilitiesJson[0] ?? 0.5) * 100);
  const isDue = row.resolveBy <= localToday();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
      <div className="min-w-0 space-y-1">
        <div className="font-medium text-ink-primary">{row.question}</div>
        <Tooltip content={`锁定指纹 ${row.lockedHash}`} triggerClassName="flex">
          <div className="flex flex-wrap items-center gap-2 font-figure text-ink-muted tabular-nums">
            <span>概率 {yesPct}%</span>
            <span>· 到期 {row.resolveBy}</span>
          </div>
        </Tooltip>
      </div>
      <ForecastResolveActions
        row={row}
        isDue={isDue}
        confirmEarly={confirmEarly}
        onToggleEarly={setConfirmEarly}
        onResolve={onResolve}
      />
    </div>
  );
}

export function ForecastComposerRow({
  ticker,
  busy,
  onLock,
}: {
  ticker: string;
  busy: boolean;
  onLock: (q: string, pct: string, by: string) => Promise<boolean>;
}) {
  const [question, setQuestion] = useState("");
  const [probPct, setProbPct] = useState("70");
  const [resolveBy, setResolveBy] = useState(defaultResolveByDate);
  return (
    <div className="grid grid-cols-1 gap-2.5 @md:grid-cols-[1fr_92px_132px_auto]">
      <Input
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        aria-label="可验证的预测命题"
        placeholder={`例如：${ticker} 未来 4 季毛利率维持 65% 以上`}
      />
      <Input
        type="text"
        inputMode="decimal"
        min={1}
        max={99}
        value={probPct}
        onChange={(e) => setProbPct(e.target.value)}
        aria-label="概率%"
        placeholder="概率%"
      />
      <Input
        type="date"
        aria-label="到期日"
        value={resolveBy}
        onChange={(e) => setResolveBy(e.target.value)}
      />
      <Button
        variant="primary"
        size="sm"
        loading={busy}
        onClick={() =>
          void onLock(question, probPct, resolveBy).then((ok) => ok && setQuestion(""))
        }
      >
        <span>锁定预测</span>
      </Button>
    </div>
  );
}
