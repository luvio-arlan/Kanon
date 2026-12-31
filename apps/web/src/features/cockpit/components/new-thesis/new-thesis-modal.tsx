"use client";

import { resolveThesisCurrency, type ThesisDetail } from "@kanon/core";
import { Button, currencyPrefix, DialogModal, Field, Input, Textarea } from "@kanon/ui";
import { IconSparkles } from "@tabler/icons-react";
import Link from "next/link";
import type { NewThesisDraft } from "../../lib/cockpit-api";
import { useNewThesisDraft } from "../../lib/use-new-thesis-draft";
import { PresetQuickPickRow, type TrackedTickerRef } from "./new-thesis-presets";
import { TickerInputControl } from "./ticker-input-control";

export interface NewThesisModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (thesis: ThesisDetail) => void;
  tracked?: readonly TrackedTickerRef[];
  requested?: NewThesisDraft | null;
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="公司名称">
          {(control) => (
            <Input
              {...control}
              value={draft.companyName}
              onChange={(e) => onPatch({ companyName: e.target.value })}
              placeholder="例如 台积电"
            />
          )}
        </Field>
        <Field label="核心赛道标签">
          {(control) => (
            <Input
              {...control}
              value={draft.sectorTag}
              onChange={(e) => onPatch({ sectorTag: e.target.value })}
              placeholder="例如 晶圆代工 · 先进封装"
            />
          )}
        </Field>
      </div>
      <Field label="核心投资逻辑">
        {(control) => (
          <Textarea
            {...control}
            value={draft.convictionSummary}
            onChange={(e) => onPatch({ convictionSummary: e.target.value })}
            placeholder="记录初步判断…"
            className="min-h-[76px]"
          />
        )}
      </Field>
    </>
  );
}

function PriceField(p: {
  ticker: string;
  value: string;
  loading: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <Field label="当前参考价">
      {(control) => (
        <Input
          {...control}
          inputMode="decimal"
          autoComplete="off"
          leading={currencyPrefix(resolveThesisCurrency({ ticker: p.ticker }))}
          value={p.value}
          placeholder={p.loading ? "正在获取报价…" : "识别后自动填入"}
          onChange={(e) => p.onChange(e.target.value)}
          className="font-figure tabular-nums"
        />
      )}
    </Field>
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
    <div aria-live="polite" className="text-xs leading-relaxed text-ink-muted">
      {p.duplicate ? (
        <Link
          href={`/thesis/${p.duplicate.id}`}
          className="font-medium text-ink-primary underline underline-offset-4"
        >
          {p.duplicate.ticker} 已在跟踪，打开原档案 →
        </Link>
      ) : (
        (p.note ?? "自动匹配公司、财报与报价。可手填或修改参考价。")
      )}
    </div>
  );
}

function IdentifyFields({
  state: s,
  duplicate,
}: {
  state: ReturnType<typeof useNewThesisDraft>;
  duplicate?: TrackedTickerRef;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TickerInputControl
          ticker={s.draft.ticker}
          bootstrapping={s.bootstrapping}
          onChange={(ticker) => s.patch({ ticker })}
          onBootstrap={() => void s.handleBootstrap()}
          onBlur={s.handleTickerBlur}
        />
        <PriceField
          ticker={s.draft.ticker}
          value={s.draft.currentPrice}
          loading={s.bootstrapping}
          onChange={(currentPrice) => s.patch({ currentPrice })}
        />
      </div>
      <IdentifyNoteRow
        duplicate={duplicate}
        note={s.bootstrapNote ?? (s.bootstrapping ? "正在识别…" : null)}
      />
    </div>
  );
}

export function NewThesisModal({
  open,
  onOpenChange,
  onCreated,
  tracked = [],
  requested,
}: NewThesisModalProps) {
  const s = useNewThesisDraft(onOpenChange, onCreated, requested);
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
        <IdentifyFields state={s} duplicate={duplicate} />
        <CompanyMetaFields draft={s.draft} onPatch={s.patch} />
      </div>
    </DialogModal>
  );
}
