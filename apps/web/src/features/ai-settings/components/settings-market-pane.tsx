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
import { useState } from "react";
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
      <span className="min-w-0 truncate text-xs text-status-fail">{p.error}</span>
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

function usePaidSource(onChanged?: () => void) {
  const initial = readMarketConfig();
  const initialPaid = isPaid(initial?.provider) && initial?.apiKey ? initial.provider : null;
  const [active, setActive] = useState<PaidSource | null>(initialPaid);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<PaidSource>(initialPaid ?? "finnhub");
  const [apiKey, setApiKey] = useState(initialPaid ? (initial?.apiKey ?? "") : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [persistence, setPersistence] = useState<KeyPersistence>(readMarketPersistence);

  const save = async () => {
    setSaving(true);
    setError(null);
    const res = await apiTestMarketProvider({ provider: source, apiKey: apiKey.trim() }).finally(
      () => setSaving(false),
    );
    if (!res?.ok) return setError(res?.message ?? "无法连接");
    if (!writeMarketConfig({ provider: source, apiKey }, persistence)) {
      return setError("浏览器存储不可用，密钥未保存");
    }
    setActive(source);
    setOpen(false);
    toast.success(`已连接 ${MARKET_PROVIDER_LICENSES[source].displayName}`);
    onChanged?.();
  };
  const reset = () => {
    writeMarketConfig(null);
    setActive(null);
    setApiKey("");
    setError(null);
    setOpen(false);
    onChanged?.();
  };
  const panel: PaidSourceState = {
    source,
    apiKey,
    saving,
    error,
    configured: active !== null,
    persistence,
    onPersistence: setPersistence,
    onSource: setSource,
    onApiKey: setApiKey,
    onReset: reset,
    onSave: () => void save(),
  };
  return { active, open, toggle: () => setOpen((v) => !v), panel };
}

export function MarketSettingsPane({ onChanged }: { onChanged?: () => void }) {
  const { active, open, toggle, panel } = usePaidSource(onChanged);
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
          <Button variant="ghost" size="sm" onClick={toggle}>
            <span>{active ? "更换" : "接入"}</span>
            <IconChevronDown
              size={15}
              stroke={1.5}
              className={open ? "rotate-180 transition-transform" : "transition-transform"}
            />
          </Button>
        </SettingsRow>
      </SettingsCard>
      {open ? <PaidSourcePanel {...panel} /> : null}
    </div>
  );
}
