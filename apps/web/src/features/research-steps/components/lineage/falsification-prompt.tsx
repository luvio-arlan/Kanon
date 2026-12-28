"use client";

import type { Hypothesis, HypothesisStatus } from "@kanon/core";
import { Button, Textarea } from "@kanon/ui";
import { useState } from "react";
import { localToday } from "@/shared/lib/input-values";
import { appendFalsificationEvidence } from "../../lib/hypothesis-helpers";

export function useFalsificationGate(item: Hypothesis, onChange: (next: Hypothesis) => void) {
  const [asking, setAsking] = useState(false);
  const selectStatus = (status: HypothesisStatus) => {
    if (status === "warning" && item.status !== "warning") return setAsking(true);
    setAsking(false);
    onChange({ ...item, status });
  };
  const confirm = (evidence: string) => {
    setAsking(false);
    const today = localToday();
    onChange({
      ...item,
      status: "warning",
      note: appendFalsificationEvidence(item.note, evidence, today),
    });
  };
  return { asking, selectStatus, confirm, cancel: () => setAsking(false) };
}

export function FalsificationPrompt(p: {
  onConfirm: (evidence: string) => void;
  onCancel: () => void;
}) {
  const [evidence, setEvidence] = useState("");
  const ready = evidence.trim().length > 0;
  return (
    <fieldset className="m-0 min-w-0 space-y-2.5 border-0 border-b border-hairline bg-status-fail-soft/40 px-6 py-4 @md:px-7">
      <legend className="float-left mb-2.5 w-full p-0 text-xs text-status-fail">
        标记为证伪预警前，写下触发它的证据：数据、出处或日期。
      </legend>
      <Textarea
        autoFocus
        variant="editorial"
        value={evidence}
        onChange={(e) => setEvidence(e.target.value)}
        aria-label="证伪证据"
        placeholder="例如：Q3 毛利率 41%，跌破红线 45%（10-Q 第 12 页）"
        className="min-h-[60px]"
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={p.onCancel}>
          取消
        </Button>
        <Button
          variant="danger"
          size="sm"
          disabled={!ready}
          onClick={() => p.onConfirm(evidence.trim())}
        >
          确认证伪预警
        </Button>
      </div>
    </fieldset>
  );
}
