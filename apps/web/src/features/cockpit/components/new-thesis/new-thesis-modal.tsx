"use client";

import type { ThesisDetail } from "@kanon/core";
import { Button, DialogModal, Input, Textarea, Tooltip, useOpenFocus } from "@kanon/ui";
import { IconLoader2, IconSparkles, IconWand } from "@tabler/icons-react";
import Link from "next/link";
import type { NewThesisDraft } from "../../lib/cockpit-api";
import { useNewThesisDraft } from "../../lib/use-new-thesis-draft";
import { PresetQuickPickRow, type TrackedTickerRef } from "./new-thesis-presets";

export interface NewThesisModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (thesis: ThesisDetail) => void;
  tracked?: readonly TrackedTickerRef[];
}

function IdentifyButton(p: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Tooltip content="自动匹配 SEC CIK、近 5 年 XBRL 与收盘价">
      <Button
        variant="titanium"
        size="md"
        disabled={p.busy || p.disabled}
        onClick={p.onClick}
        className="shrink-0"
      >
        {p.busy ? (
          <IconLoader2 size={14} stroke={1.5} className="animate-spin" />
        ) : (
          <IconWand size={14} stroke={1.5} />
        )}
        <span>识别</span>
      </Button>
    </Tooltip>
  );
}

function TickerInputControl(props: {
  ticker: string;
  bootstrapping: boolean;
  onChange: (next: string) => void;
  onBootstrap: () => void;
  onBlur: () => void;
}) {
  const inputRef = useOpenFocus<HTMLInputElement>();
  return (
    <div>
      <label htmlFor="new-ticker" className="mb-1.5 block text-xs font-medium text-ink-muted">
        股票代码
      </label>
      <div className="flex gap-1.5">
        <Input
          ref={inputRef}
          id="new-ticker"
          value={props.ticker}
          onChange={(e) => props.onChange(e.target.value.toUpperCase().replace(/\s+/g, ""))}
          onBlur={props.onBlur}
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          onKeyDown={(e) => {
            if (e.key === "Enter" && props.ticker.trim()) {
              e.preventDefault();
              props.onBootstrap();
            }
          }}
          placeholder="如 AVGO / TSM"
          className="font-mono uppercase"
        />
        <IdentifyButton
          busy={props.bootstrapping}
          disabled={!props.ticker.trim()}
          onClick={props.onBootstrap}
        />
      </div>
    </div>
  );
}

function CompanyMetaFields({
  draft,
  onPatch,
}: {
  draft: NewThesisDraft;
  onPatch: (patch: Partial<NewThesisDraft>) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="new-name" className="mb-1.5 block text-xs font-medium text-ink-muted">
            公司名称
          </label>
          <Input
            id="new-name"
            value={draft.companyName}
            onChange={(e) => onPatch({ companyName: e.target.value })}
            placeholder="例如 台积电"
          />
        </div>
        <div>
          <label htmlFor="new-sector" className="mb-1.5 block text-xs font-medium text-ink-muted">
            核心赛道标签
          </label>
          <Input
            id="new-sector"
            value={draft.sectorTag}
            onChange={(e) => onPatch({ sectorTag: e.target.value })}
            placeholder="例如 晶圆代工 · 先进封装"
          />
        </div>
      </div>
      <div>
        <label htmlFor="new-summary" className="mb-1.5 block text-xs font-medium text-ink-muted">
          核心投资逻辑
        </label>
        <Textarea
          id="new-summary"
          value={draft.convictionSummary}
          onChange={(e) => onPatch({ convictionSummary: e.target.value })}
          placeholder="记录初步判断…"
          className="min-h-[76px]"
        />
      </div>
    </>
  );
}

function PriceField({
  value,
  loading,
  onChange,
}: {
  value: string;
  loading: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor="new-price" className="mb-1.5 block text-xs font-medium text-ink-muted">
        当前参考价 ($)
      </label>
      <Input
        id="new-price"
        type="number"
        inputMode="decimal"
        min={0.01}
        step={0.01}
        value={value}
        placeholder={loading ? "正在获取实时报价…" : "识别后自动填入"}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono tabular-nums"
      />
    </div>
  );
}

function NewThesisFooter(p: {
  submitting: boolean;
  canSubmit: boolean;
  onCancel: () => void;
  onCreate: () => void;
}) {
  return (
    <>
      <Button variant="outline" size="md" onClick={p.onCancel}>
        取消
      </Button>
      <Button
        variant="primary"
        size="md"
        loading={p.submitting}
        disabled={!p.canSubmit}
        onClick={p.onCreate}
      >
        {p.submitting ? "正在建立研究档案…" : "创建并开始研究"}
      </Button>
    </>
  );
}

function IdentifyNoteRow(p: { duplicate?: TrackedTickerRef; note: string | null }) {
  return (
    <div
      aria-live="polite"
      className={`min-h-7 rounded-control px-3 py-1.5 font-mono text-xs text-ink-secondary ${p.note || p.duplicate ? "bg-titanium-subtle" : ""}`}
    >
      {p.duplicate ? (
        <Link href={`/thesis/${p.duplicate.id}`} className="text-accent-coral hover:underline">
          {p.duplicate.ticker} 已在跟踪，打开原档案 →
        </Link>
      ) : (
        p.note
      )}
    </div>
  );
}

export function NewThesisModal({
  open,
  onOpenChange,
  onCreated,
  tracked = [],
}: NewThesisModalProps) {
  const s = useNewThesisDraft(onOpenChange, onCreated);
  const duplicate = tracked.find(
    (t) => t.ticker.toUpperCase() === s.draft.ticker.trim().toUpperCase(),
  );
  return (
    <DialogModal
      open={open}
      onOpenChange={onOpenChange}
      title="新建研究标的"
      icon={<IconSparkles size={18} stroke={1.5} />}
      footer={
        <NewThesisFooter
          submitting={s.submitting}
          canSubmit={s.canSubmit && !duplicate}
          onCancel={() => onOpenChange(false)}
          onCreate={s.handleCreate}
        />
      }
    >
      <PresetQuickPickRow activeTicker={s.draft.ticker} tracked={tracked} onPick={s.pickPreset} />
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TickerInputControl
            ticker={s.draft.ticker}
            bootstrapping={s.bootstrapping}
            onChange={(ticker) => s.patch({ ticker })}
            onBootstrap={() => void s.handleBootstrap()}
            onBlur={s.handleTickerBlur}
          />
          <PriceField
            value={s.draft.currentPrice}
            loading={s.bootstrapping}
            onChange={(currentPrice) => s.patch({ currentPrice })}
          />
        </div>
        <IdentifyNoteRow
          duplicate={duplicate}
          note={s.bootstrapNote ?? (s.bootstrapping ? "正在识别…" : null)}
        />
        <CompanyMetaFields draft={s.draft} onPatch={s.patch} />
      </div>
    </DialogModal>
  );
}
