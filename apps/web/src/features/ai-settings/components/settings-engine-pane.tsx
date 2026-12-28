"use client";

import type { ByokProvider } from "@kanon/core";
import { Badge, Button, Field, Input, SettingsCard, SettingsRow } from "@kanon/ui";
import { IconChevronDown, IconShieldLock } from "@tabler/icons-react";
import { useState } from "react";
import type { KeyPersistence } from "@/shared/lib/client-provider-storage";
import {
  EndpointFields,
  endpointProblem,
  PROVIDERS,
  ProviderPicker,
} from "./engine-endpoint-fields";
import { KeyPersistencePicker } from "./key-persistence-picker";

export interface EngineSettingsPaneProps {
  provider: ByokProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  activeProvider: ByokProvider | null;
  persistence: KeyPersistence;
  onPersistence: (next: KeyPersistence) => void;
  onProvider: (next: ByokProvider) => void;
  onApiKey: (next: string) => void;
  onEndpoint: (next: { model: string; baseUrl: string }) => void;
  onClear: () => void;
  onSave: () => void;
}

function OverrideFooterBar(p: {
  problem: string | null;
  active: boolean;
  onClear: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
        {p.problem ?? (
          <>
            <IconShieldLock size={14} stroke={1.5} className="text-status-pass" />
            密钥不存入服务器
          </>
        )}
      </span>
      <div className="flex items-center gap-2">
        {p.active ? (
          <Button variant="ghost" size="sm" onClick={p.onClear}>
            恢复默认
          </Button>
        ) : null}
        <Button variant="primary" size="sm" disabled={p.problem !== null} onClick={p.onSave}>
          保存
        </Button>
      </div>
    </div>
  );
}

function CustomOverridePanel(p: EngineSettingsPaneProps) {
  const problem = p.apiKey.trim() ? endpointProblem(p) : "请填写 API Key";
  return (
    <div className="space-y-5 rounded-panel border border-hairline bg-muted/35 p-5">
      <ProviderPicker value={p.provider} onChange={p.onProvider} />
      <EndpointFields {...p} />
      <Field label="API Key">
        {(control) => (
          <Input
            {...control}
            type="password"
            maxLength={160}
            value={p.apiKey}
            onChange={(e) => p.onApiKey(e.target.value)}
            autoComplete="off"
            className="font-mono"
          />
        )}
      </Field>
      <KeyPersistencePicker value={p.persistence} onChange={p.onPersistence} />
      <OverrideFooterBar
        problem={problem}
        active={p.activeProvider !== null}
        onClear={p.onClear}
        onSave={p.onSave}
      />
    </div>
  );
}

export function EngineSettingsPane(p: EngineSettingsPaneProps) {
  const [showCustom, setShowCustom] = useState(p.activeProvider !== null);
  const active = PROVIDERS.find((item) => item.id === p.activeProvider)?.label;
  return (
    <div className="space-y-5">
      <SettingsCard>
        <SettingsRow label="研究引擎">
          <Badge variant="pass">{active ? `自有密钥 · ${active}` : "已就绪"}</Badge>
        </SettingsRow>
        <SettingsRow label="使用自己的密钥">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={showCustom}
            onClick={() => setShowCustom((v) => !v)}
          >
            <span>{active ? "管理" : "接入"}</span>
            <IconChevronDown
              size={15}
              stroke={1.5}
              className={showCustom ? "rotate-180 transition-transform" : "transition-transform"}
            />
          </Button>
        </SettingsRow>
      </SettingsCard>
      {showCustom ? <CustomOverridePanel {...p} /> : null}
    </div>
  );
}
