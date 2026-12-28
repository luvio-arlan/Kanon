"use client";

import { ActionMenu, Button, DisciplineSwitch, formatMoney, Input } from "@kanon/ui";
import { IconCheck, IconChevronDown, IconFileCheck, IconUpload } from "@tabler/icons-react";
import { useRef } from "react";
import type { LedgerAccountSummary } from "../../lib/portfolio-w2-api";

function IbkrAccountMenu({
  accounts,
  active,
  onSelect,
}: {
  accounts: readonly LedgerAccountSummary[];
  active: LedgerAccountSummary;
  onSelect: (id: string) => void;
}) {
  return (
    <ActionMenu
      ariaLabel="选择目标账本账户"
      triggerClassName="h-9 px-3 text-xs"
      trigger={
        <>
          <span className="max-w-[200px] truncate font-medium text-ink-primary">
            {active.name} · {active.baseCurrency}
          </span>
          <span className="font-figure text-xs text-ink-muted tabular-nums">
            {formatMoney(active.cashBalance, active.baseCurrency)}
          </span>
          <IconChevronDown
            size={13}
            stroke={1.5}
            className="kanon-chevron text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
          />
        </>
      }
      items={accounts.map((a) => ({
        id: a.id,
        label: a.name,
        description: `${a.baseCurrency} · 现金 ${formatMoney(a.cashBalance, a.baseCurrency)}`,
        selected: a.id === active.id,
        onSelect: () => onSelect(a.id),
      }))}
    />
  );
}

export function IbkrAccountBar({
  accounts,
  active,
  onSelect,
  onFileSelected,
}: {
  accounts: readonly LedgerAccountSummary[];
  active: LedgerAccountSummary;
  onSelect: (id: string) => void;
  onFileSelected: (file: File | undefined) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <IbkrAccountMenu accounts={accounts} active={active} onSelect={onSelect} />
      <input
        ref={fileRef}
        type="file"
        accept=".xml,.csv,text/xml,text/csv"
        className="hidden"
        onChange={(e) => {
          onFileSelected(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
        <IconUpload size={14} stroke={1.5} />
        <span>选择 XML / CSV</span>
      </Button>
    </div>
  );
}

function IbkrActionButtons(p: {
  busy: "preview" | "commit" | null;
  hasPayload: boolean;
  noLeverage: boolean;
  onPreview: () => void;
  onCommit: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        loading={p.busy === "preview"}
        disabled={!p.hasPayload || p.busy !== null}
        onClick={p.onPreview}
      >
        {p.busy !== "preview" ? <IconFileCheck size={14} stroke={1.5} /> : null}
        <span>干跑对账</span>
      </Button>
      <Button
        variant="primary"
        size="sm"
        loading={p.busy === "commit"}
        disabled={!p.hasPayload || !p.noLeverage || p.busy !== null}
        onClick={p.onCommit}
      >
        {p.busy !== "commit" ? <IconCheck size={14} stroke={1.5} /> : null}
        <span>确认导入</span>
      </Button>
    </div>
  );
}

function IbkrCommitSwitches(p: {
  noLeverage: boolean;
  requireReconciled: boolean;
  onNoLeverage: (v: boolean) => void;
  onRequireReconciled: (v: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <DisciplineSwitch
        compact
        tone="danger"
        label="确认本批次无融资杠杆"
        isSelected={p.noLeverage}
        onChange={p.onNoLeverage}
      />
      <DisciplineSwitch
        compact
        label="仅对账一致时提交"
        isSelected={p.requireReconciled}
        onChange={p.onRequireReconciled}
      />
    </div>
  );
}

export function IbkrCommitControls(p: {
  expectedCash: string;
  baseCurrency: string;
  noLeverage: boolean;
  requireReconciled: boolean;
  busy: "preview" | "commit" | null;
  hasPayload: boolean;
  onExpectedCash: (v: string) => void;
  onNoLeverage: (v: boolean) => void;
  onRequireReconciled: (v: boolean) => void;
  onPreview: () => void;
  onCommit: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[132px_minmax(0,1fr)] items-center gap-2.5">
        <label htmlFor="ibkr-ending-cash" className="text-xs text-ink-muted">
          期末现金对账基准
        </label>
        <Input
          id="ibkr-ending-cash"
          type="text"
          inputMode="decimal"
          step={0.01}
          value={p.expectedCash}
          onChange={(e) => p.onExpectedCash(e.target.value)}
          placeholder={`可选（${p.baseCurrency}）`}
          className="h-8 font-figure text-xs tabular-nums"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-hairline py-2.5">
        <IbkrCommitSwitches
          noLeverage={p.noLeverage}
          requireReconciled={p.requireReconciled}
          onNoLeverage={p.onNoLeverage}
          onRequireReconciled={p.onRequireReconciled}
        />
        <IbkrActionButtons
          busy={p.busy}
          hasPayload={p.hasPayload}
          noLeverage={p.noLeverage}
          onPreview={p.onPreview}
          onCommit={p.onCommit}
        />
      </div>
    </div>
  );
}
