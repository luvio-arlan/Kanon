"use client";

import type { EmotionState, TradeAction } from "@kanon/core";
import { Button, ButtonGroup, ButtonGroupItem, currencyPrefix, DisciplineSwitch } from "@kanon/ui";
import { IconAlertCircle, IconShieldLock } from "@tabler/icons-react";
import { DecimalInput } from "@/shared/components/decimal-input";

const ACTION_OPTIONS: ReadonlyArray<{ id: TradeAction; label: string }> = [
  { id: "buy", label: "首次建仓" },
  { id: "add", label: "分批加仓" },
  { id: "hold", label: "耐心持有" },
  { id: "trim", label: "纪律减仓" },
  { id: "pass", label: "放弃观望" },
];

const EMOTION_OPTIONS: ReadonlyArray<{ id: EmotionState; label: string }> = [
  { id: "calm", label: "冷静理性" },
  { id: "hesitant", label: "犹豫观望" },
  { id: "fomo", label: "追高焦虑" },
  { id: "fearful", label: "恐慌承压" },
];

export function TradeActionRow({
  action,
  onAction,
}: {
  action: TradeAction | null;
  onAction: (next: TradeAction) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-ink-muted">交易动作</div>
      <ButtonGroup ariaLabel="交易动作">
        {ACTION_OPTIONS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            size="sm"
            tone={
              opt.id === "buy" || opt.id === "add" ? "pass" : opt.id === "trim" ? "warn" : "neutral"
            }
            selected={action === opt.id}
            onClick={() => onAction(opt.id)}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

function EmotionButtons({
  emotion,
  onEmotion,
}: {
  emotion: EmotionState | null;
  onEmotion: (next: EmotionState) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-ink-muted">情绪自检</div>
      <ButtonGroup ariaLabel="情绪自检">
        {EMOTION_OPTIONS.map((opt) => (
          <ButtonGroupItem
            key={opt.id}
            size="sm"
            tone={opt.id === "fomo" || opt.id === "fearful" ? "warn" : "neutral"}
            selected={emotion === opt.id}
            onClick={() => onEmotion(opt.id)}
          >
            {opt.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
    </div>
  );
}

export function EmotionAndPriceRow(props: {
  emotion: EmotionState | null;
  priceAnchor: number;
  currency: string;
  onEmotion: (next: EmotionState) => void;
  onPrice: (next: number) => void;
}) {
  const highEmotion = props.emotion === "fomo" || props.emotion === "fearful";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <EmotionButtons emotion={props.emotion} onEmotion={props.onEmotion} />
        <div className="w-36">
          <label htmlFor="disc-price" className="mb-1.5 block text-xs text-ink-muted">
            锚定参考价
          </label>
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 font-mono text-xs text-ink-muted"
            >
              {currencyPrefix(props.currency)}
            </span>
            <DecimalInput
              id="disc-price"
              min={0.5}
              step={0.5}
              value={props.priceAnchor}
              onValue={props.onPrice}
              className="h-9 pl-10 font-figure tabular-nums"
            />
          </div>
        </div>
      </div>
      {highEmotion ? (
        <div className="flex items-center gap-1.5 text-xs text-status-warn">
          <IconAlertCircle size={14} stroke={1.5} />
          <span>检测到情绪波动，建议冷静 24 小时后再执行真实仓位动作</span>
        </div>
      ) : null}
    </div>
  );
}

function SignatureButtons(props: {
  disabled: boolean;
  submitting: boolean;
  onCancel?: () => void;
  onSave: () => Promise<void>;
}) {
  return (
    <div className="flex items-center gap-2">
      {props.onCancel ? (
        <Button variant="ghost" size="sm" onClick={props.onCancel}>
          收起
        </Button>
      ) : null}
      <Button
        variant="primary"
        size="sm"
        loading={props.submitting}
        disabled={props.disabled}
        onClick={props.onSave}
      >
        <span>签字入账</span>
      </Button>
    </div>
  );
}

export function DisciplineSignatureStrip(props: {
  noLeverage: boolean;
  positionCap: boolean;
  blocked: boolean;
  submitting: boolean;
  canSubmit: boolean;
  onNoLeverage: (next: boolean) => void;
  onPositionCap: (next: boolean) => void;
  onCancel?: () => void;
  onSave: () => Promise<void>;
}) {
  return (
    <div className="space-y-2.5 border-t border-hairline pt-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <DisciplineSwitch
            compact
            label="零杠杆确认"
            isSelected={props.noLeverage}
            onChange={props.onNoLeverage}
            tone="danger"
          />
          <DisciplineSwitch
            compact
            label="严守单票仓位上限"
            isSelected={props.positionCap}
            onChange={props.onPositionCap}
          />
        </div>
        <SignatureButtons
          disabled={props.submitting || props.blocked || !props.canSubmit}
          submitting={props.submitting}
          onCancel={props.onCancel}
          onSave={props.onSave}
        />
      </div>
      {props.canSubmit ? null : (
        <p className="text-xs text-ink-muted">先写下离场条件，再逐项确认并签字。</p>
      )}
      {props.canSubmit && props.blocked ? (
        <div className="flex items-center gap-1.5 text-xs font-medium text-status-fail">
          <IconShieldLock size={14} stroke={1.5} />
          <span>未确认「零杠杆约束」前无法提交仓位记录</span>
        </div>
      ) : null}
    </div>
  );
}
