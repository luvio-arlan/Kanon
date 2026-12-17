"use client";

import { Button, Input, SettingsSectionLabel } from "@kanon/ui";
import { IconKey, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  apiDeleteVaultCredential,
  apiSaveVaultCredential,
  type MaskedAiCred,
} from "../../lib/security-vault-api";
import { EndpointInputs, PROVIDERS } from "../settings-engine-pane";

type VaultProvider = (typeof PROVIDERS)[number]["id"];

function formatBaseHost(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).host;
  } catch (err) {
    void err;
    return null;
  }
}

function VaultCredsList({
  creds,
  onRemove,
}: {
  creds: readonly MaskedAiCred[];
  onRemove: (provider: string) => void;
}) {
  if (creds.length === 0) return null;
  return (
    <div className="divide-y divide-hairline border-t border-hairline pt-2">
      {creds.map((c) => {
        const host = formatBaseHost(c.baseUrl);
        return (
          <div key={c.id} className="flex items-center justify-between gap-2 py-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-ink-primary">
              <span className="truncate">
                {PROVIDERS.find((p) => p.id === c.provider)?.label ?? c.provider} · {c.keyHint}
                {c.defaultModel && ` · ${c.defaultModel}`}
                {host && ` · ${host}`}
              </span>
              {c.updatedAt ? (
                <span className="font-sans text-ink-muted">{c.updatedAt.slice(0, 10)}</span>
              ) : null}
            </div>
            <Button variant="ghost" size="sm" onClick={() => onRemove(c.provider)}>
              <IconTrash size={13} stroke={1.5} />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

function VaultProviderButtons({
  provider,
  onChange,
}: {
  provider: VaultProvider;
  onChange: (p: VaultProvider) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {PROVIDERS.map(({ id: p, label }) => (
        <Button
          key={p}
          variant={provider === p ? "primary" : "outline"}
          size="sm"
          onClick={() => onChange(p)}
        >
          <span>{label}</span>
        </Button>
      ))}
    </div>
  );
}

export function VaultSection({
  creds,
  onChanged,
}: {
  creds: readonly MaskedAiCred[];
  onChanged: () => void;
}) {
  const [provider, setProvider] = useState<VaultProvider>("gemini");
  const existing = creds.find((c) => c.provider === provider);
  return (
    <div>
      <SettingsSectionLabel>服务端密钥库</SettingsSectionLabel>
      <div className="space-y-3 rounded-panel border border-hairline bg-surface p-4 text-xs">
        <VaultProviderButtons provider={provider} onChange={setProvider} />
        <VaultForm
          key={`${provider}:${existing?.updatedAt ?? "none"}`}
          provider={provider}
          existing={existing}
          onChanged={onChanged}
        />
        <VaultCredsList
          creds={creds}
          onRemove={(p) => void apiDeleteVaultCredential(p).then(onChanged)}
        />
      </div>
    </div>
  );
}

function VaultForm({
  provider,
  existing,
  onChanged,
}: {
  provider: VaultProvider;
  existing?: MaskedAiCred;
  onChanged: () => void;
}) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? "");
  const [model, setModel] = useState(existing?.defaultModel ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (apiKey.trim().length < 8) return void toast.error("请输入完整 API Key");
    setSaving(true);
    const res = await apiSaveVaultCredential({ provider, apiKey, baseUrl, defaultModel: model });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    setApiKey("");
    toast.success("已保存");
    onChanged();
  }
  return (
    <>
      <EndpointInputs
        provider={provider}
        model={model}
        baseUrl={baseUrl}
        onModel={setModel}
        onBaseUrl={setBaseUrl}
      />
      <div className="flex items-center gap-2">
        <Input
          type="password"
          maxLength={256}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          aria-label="输入 API Key"
          placeholder="输入 API Key"
        />
        <Button variant="primary" size="sm" loading={saving} onClick={() => void save()}>
          <IconKey size={14} stroke={1.5} />
          <span>保存</span>
        </Button>
      </div>
    </>
  );
}
