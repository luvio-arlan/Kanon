"use client";

import { type ByokProvider, getDefaultModelId } from "@kanon/core";
import {
  Badge,
  Button,
  ButtonGroup,
  ButtonGroupItem,
  Input,
  SettingsCard,
  SettingsRow,
} from "@kanon/ui";
import { IconChevronDown, IconShieldLock } from "@tabler/icons-react";
import { useState } from "react";
import type { KeyPersistence } from "@/shared/lib/client-provider-storage";
import { KeyPersistencePicker } from "./key-persistence-picker";

export const PROVIDERS: ReadonlyArray<{ id: ByokProvider; label: string }> = [
  { id: "gemini", label: "Gemini" },
  { id: "anthropic", label: "Claude" },
  { id: "openai", label: "OpenAI" },
  { id: "openai_compatible", label: "兼容接口" },
];

export interface EngineSettingsPaneProps {
  provider: ByokProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  hasByok: boolean;
  persistence: KeyPersistence;
  onPersistence: (next: KeyPersistence) => void;
  onProvider: (next: ByokProvider) => void;
  onApiKey: (next: string) => void;
  onModel: (next: string) => void;
  onBaseUrl: (next: string) => void;
  onClear: () => void;
  onSave: () => void;
}

function OverrideFooterBar(p: { hasByok: boolean; onClear: () => void; onSave: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
        <IconShieldLock size={14} stroke={1.5} className="text-status-pass" />
        <span>不上传服务器</span>
      </span>
      <div className="flex items-center gap-2">
        {p.hasByok ? (
          <Button variant="ghost" size="sm" onClick={p.onClear}>
            恢复默认
          </Button>
        ) : null}
        <Button variant="primary" size="sm" onClick={p.onSave}>
          保存
        </Button>
      </div>
    </div>
  );
}

export function EndpointInputs(p: {
  provider: ByokProvider;
  model: string;
  baseUrl: string;
  onModel: (next: string) => void;
  onBaseUrl: (next: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Input
        value={p.model}
        maxLength={100}
        onChange={(e) => p.onModel(e.target.value)}
        aria-label="模型 ID"
        placeholder={getDefaultModelId(p.provider)}
        className="font-mono"
      />
      <Input
        value={p.baseUrl}
        maxLength={240}
        onChange={(e) => p.onBaseUrl(e.target.value)}
        aria-label="Base URL"
        placeholder={p.provider === "openai_compatible" ? "Base URL" : "Base URL（可选）"}
        className="font-mono"
      />
    </div>
  );
}

function CustomOverridePanel(p: EngineSettingsPaneProps) {
  return (
    <div className="space-y-3.5 rounded-panel border border-hairline bg-muted/35 p-5">
      <ButtonGroup ariaLabel="模型服务商">
        {PROVIDERS.map((item) => (
          <ButtonGroupItem
            key={item.id}
            size="sm"
            selected={p.provider === item.id}
            onClick={() => p.onProvider(item.id)}
          >
            {item.label}
          </ButtonGroupItem>
        ))}
      </ButtonGroup>
      <Input
        type="password"
        maxLength={160}
        value={p.apiKey}
        onChange={(e) => p.onApiKey(e.target.value)}
        aria-label="API Key"
        placeholder="API Key"
        className="font-mono"
      />
      <EndpointInputs
        provider={p.provider}
        model={p.model}
        baseUrl={p.baseUrl}
        onModel={p.onModel}
        onBaseUrl={p.onBaseUrl}
      />
      <KeyPersistencePicker value={p.persistence} onChange={p.onPersistence} />
      <OverrideFooterBar hasByok={p.hasByok} onClear={p.onClear} onSave={p.onSave} />
    </div>
  );
}

export function EngineSettingsPane(p: EngineSettingsPaneProps) {
  const [showCustom, setShowCustom] = useState(false);
  return (
    <div className="space-y-5">
      <SettingsCard>
        <SettingsRow label="研究引擎">
          <Badge variant="pass">{p.hasByok ? "自有密钥" : "已就绪"}</Badge>
        </SettingsRow>
        <SettingsRow label="使用自己的密钥">
          <Button variant="ghost" size="sm" onClick={() => setShowCustom((v) => !v)}>
            <span>{p.hasByok ? "管理" : "接入"}</span>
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
