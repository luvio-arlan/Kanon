"use client";
import { Button, Input, Tooltip, useOpenFocus } from "@kanon/ui";
import { IconLoader2, IconWand } from "@tabler/icons-react";

function IdentifyButton(p: { busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Tooltip
      content={
        p.disabled
          ? "请先输入股票代码"
          : p.busy
            ? "正在识别"
            : "自动匹配 SEC CIK、近 5 年 XBRL 与收盘价"
      }
    >
      <Button
        variant="titanium"
        size="md"
        aria-disabled={p.busy || p.disabled}
        onClick={p.busy || p.disabled ? undefined : p.onClick}
        className="shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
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

export function TickerInputControl(props: {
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
            if (
              !e.nativeEvent.isComposing &&
              !e.repeat &&
              !props.bootstrapping &&
              e.key === "Enter" &&
              props.ticker.trim()
            ) {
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
