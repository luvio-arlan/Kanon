"use client";

import { MARKET_PROVIDER_LICENSES, type MarketDataSource } from "@kanon/core";
import {
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupItem,
  Field,
  Input,
  SettingsCard,
  SettingsRow,
} from "@kanon/ui";
import { IconChevronDown } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type KeyPersistence,
  readMarketConfig,
  readMarketPersistence,
  writeMarketConfig,
} from "@/shared/lib/client-provider-storage";
import { apiTestMarketProvider } from "../lib/market-storage";
import { KeyPersistencePicker } from "./key-persistence-picker";

type PaidSource = Exclude<MarketDataSource, "yahoo">;

const PAID_SOURCES: readonly PaidSource[] = ["finnhub", "fmp", "polygon"];

function isPaid(value: string | undefined): value is PaidSource {
  return PAID_SOURCES.includes(value as PaidSource);
}

interface PaidSourceState {
  source: PaidSource;
  apiKey: string;
  saving: boolean;
  error: string | null;
  configured: boolean;
  persistence: KeyPersistence;
  onPersistence: (next: KeyPersistence) => void;
  onSource: (next: PaidSource) => void;
  onApiKey: (next: string) => void;
  onReset: () => void;
  onSave: () => void;
}

function PaidSourceFooter(p: PaidSourceState) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span role="alert" className="min-w-0 break-words text-xs text-status-fail">
        {p.error}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        {p.configured ? (
          <Button variant="ghost" size="sm" onClick={p.onReset}>
            恢复默认
          </Button>
        ) : null}
        <Button
          variant="primary"
          size="sm"
          loading={p.saving}
          disabled={!p.apiKey.trim()}
          onClick={p.onSave}
        >
          保存
        </Button>
      </div>
    </div>
  );
}

function PaidSourcePanel(p: PaidSourceState) {
  return (
    <div className="space-y-5 rounded-panel border border-hairline bg-muted/35 p-5">
      <ButtonGroup ariaLabel="行情源">
        {PAID_SOURCES.map((id) => (
          <ButtonGroupItem
            key={id}
            size="sm"
            selected={p.source === id}
            onClick={() => p.onSource(id)}
          >
            {MARKET_PROVIDER_LICENSES[id].displayName}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <Field label="API Key">
        {(control) => (
          <Input
            {...control}
            type="password"
            maxLength={128}
            value={p.apiKey}
            onChange={(e) => p.onApiKey(e.target.value.slice(0, 128))}
            autoComplete="off"
            className="font-mono"
          />
        )}
      </Field>
      <KeyPersistencePicker value={p.persistence} onChange={p.onPersistence} />
      <PaidSourceFooter {...p} />
    </div>
  );
}

function useProviderCheck(onSaved: (next: PaidSource | null) => void) {
  const pending = useRef<AbortController | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setSaving(false);
    setError(null);
  }

  async function save(provider: PaidSource, apiKey: string, persistence: KeyPersistence) {
    cancel();
    const ctrl = new AbortController();
    pending.current = ctrl;
    setSaving(true);
    const config = { provider, apiKey: apiKey.trim() };
    const res = await apiTestMarketProvider(config, ctrl.signal);
    if (ctrl.signal.aborted) return;
    pending.current = null;
    setSaving(false);
    if (!res?.ok) return setError(res?.message ?? "无法连接");
    if (res.provider !== provider || res.quote?.source !== provider) {
      return setError("返回的行情源与选择不符，未保存");
    }
    if (!writeMarketConfig(config, persistence)) return setError("浏览器存储不可用，密钥未保存");
    toast.success(`已连接 ${MARKET_PROVIDER_LICENSES[provider].displayName}`);
    onSaved(provider);
  }

  function reset() {
    cancel();
    if (!writeMarketConfig(null)) return setError("浏览器存储不可用，未能恢复默认");
    onSaved(null);
  }

  return { save, reset, cancel, saving, error };
}

type SourceDraft = Pick<PaidSourceState, "source" | "apiKey" | "persistence">;

function storedProvider() {
  const saved = readMarketConfig();
  return isPaid(saved?.provider) && saved?.apiKey ? saved.provider : null;
}

function sourceDraft(source: PaidSource, persistence = readMarketPersistence()): SourceDraft {
  const saved = readMarketConfig();
  return { source, persistence, apiKey: saved?.provider === source ? saved.apiKey : "" };
}

function usePaidSource(onChanged?: () => void) {
  const [active, setActive] = useState<PaidSource | null>(storedProvider);
  const [draft, setDraft] = useState<SourceDraft | null>(null);
  const check = useProviderCheck((next) => {
    setActive(next);
    setDraft(null);
    onChanged?.();
  });

  function toggle() {
    check.cancel();
    setDraft(draft ? null : sourceDraft(active ?? "finnhub"));
  }

  function edit(next: Partial<SourceDraft>) {
    check.cancel();
    setDraft((prev) => prev && { ...prev, ...next });
  }

  const panel: PaidSourceState | null = draft
    ? {
        ...draft,
        saving: check.saving,
        error: check.error,
        configured: active !== null,
        onPersistence: (persistence) => edit({ persistence }),
        onSource: (next) => {
          if (next !== draft.source) edit(sourceDraft(next, draft.persistence));
        },
        onApiKey: (apiKey) => edit({ apiKey }),
        onReset: check.reset,
        onSave: () => void check.save(draft.source, draft.apiKey, draft.persistence),
      }
    : null;
  return { active, toggle, panel };
}

export function MarketSettingsPane({ onChanged }: { onChanged?: () => void }) {
  const { active, toggle, panel } = usePaidSource(onChanged);
  return (
    <div className="space-y-5">
      <SettingsCard>
        <SettingsRow label="行情">
          <Badge variant="pass">
            {active ? MARKET_PROVIDER_LICENSES[active].displayName : "已内置"}
          </Badge>
        </SettingsRow>
        <SettingsRow label="SEC 财报">
          <Badge variant="pass">已内置</Badge>
        </SettingsRow>
        <SettingsRow label="付费行情源" description="选 FMP 还会显示分析师预期">
          <Button variant="ghost" size="sm" onClick={toggle} aria-expanded={!!panel}>
            <span>{active ? "更换" : "接入"}</span>
            <IconChevronDown
              size={15}
              stroke={1.5}
              className={panel ? "rotate-180 transition-transform" : "transition-transform"}
            />
          </Button>
        </SettingsRow>
      </SettingsCard>
      {panel ? <PaidSourcePanel {...panel} /> : null}
    </div>
  );
}
