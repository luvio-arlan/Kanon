"use client";

import { AlertRuleUpsertResponseSchema } from "@kanon/core";
import { Spinner, Tooltip } from "@kanon/ui";
import { IconBell, IconBellFilled } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import { kanonFetch } from "../lib/kanon-fetch";

export type AlertToggleConfig =
  | { kind: "price_hurdle"; thesisId: string; targetPrice: number; direction?: "below" | "above" }
  | { kind: "pe_band_breach"; thesisId: string }
  | { kind: "form8k_redflag"; thesisId: string };

async function persistAlertRuleToggle(rule: AlertToggleConfig, enabled: boolean): Promise<boolean> {
  const configJson =
    rule.kind === "price_hurdle"
      ? { targetPrice: rule.targetPrice, direction: rule.direction ?? "below" }
      : {};
  const res = await kanonFetch("/api/inbox", AlertRuleUpsertResponseSchema, {
    method: "POST",
    body: { op: "upsert_rule", thesisId: rule.thesisId, kind: rule.kind, configJson, enabled },
  });
  return res.ok;
}

function resolveBellClass(disabled: boolean, enabled: boolean): string {
  const base =
    "inline-flex h-7 w-7 items-center justify-center rounded-badge transition-[background-color,color] duration-150 ease-[var(--ease-kanon)] focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70";
  if (disabled) return `${base} cursor-not-allowed text-ink-muted/35`;
  if (enabled)
    return `${base} cursor-pointer text-accent-coral hover:bg-accent-coral-soft active:bg-accent-coral-soft/80`;
  return `${base} cursor-pointer text-ink-muted hover:bg-muted hover:text-ink-primary active:bg-titanium`;
}

export function AlertBellToggle({
  rule,
  initialEnabled = false,
  disabled = false,
  title,
}: {
  rule: AlertToggleConfig;
  initialEnabled?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (disabled || busy) return;
    const next = !enabled;
    setBusy(true);
    const ok = await persistAlertRuleToggle(rule, next);
    setBusy(false);
    if (ok) setEnabled(next);
    else toast.error("提醒设置未保存，请重试");
  }

  return (
    <Tooltip content={title}>
      <button
        type="button"
        aria-disabled={disabled || busy}
        onClick={() => void toggle()}
        aria-label={title ?? "切换自动提醒"}
        aria-pressed={enabled}
        className={resolveBellClass(disabled, enabled)}
      >
        {busy ? (
          <Spinner size="xs" decorative />
        ) : enabled ? (
          <IconBellFilled size={14} stroke={1.5} />
        ) : (
          <IconBell size={14} stroke={1.5} />
        )}
      </button>
    </Tooltip>
  );
}
