"use client";

import { Button, Field, Input, SettingsSectionLabel, Tooltip } from "@kanon/ui";
import { IconKey, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  apiDeleteVaultCredential,
  apiSaveVaultCredential,
  type MaskedAiCred,
} from "../../lib/security-vault-api";
import {
  EndpointFields,
  endpointProblem,
  PROVIDERS,
  ProviderPicker,
} from "../engine-endpoint-fields";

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
            <Tooltip content="删除这条密钥">
              <Button
                variant="ghost"
                size="sm"
                aria-label={`删除 ${PROVIDERS.find((p) => p.id === c.provider)?.label ?? c.provider} 密钥`}
                onClick={() => onRemove(c.provider)}
              >
                <IconTrash size={14} stroke={1.5} />
              </Button>
            </Tooltip>
          </div>
        );
      })}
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
      <div className="space-y-5 rounded-panel border border-hairline bg-surface p-5 text-xs">
        <ProviderPicker value={provider} onChange={setProvider} />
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

interface VaultFormProps {
  provider: VaultProvider;
  existing?: MaskedAiCred;
  onChanged: () => void;
}

function useVaultDraft({ provider, existing, onChanged }: VaultFormProps) {
  const [apiKey, setApiKey] = useState("");
  const [endpoint, setEndpoint] = useState({
    baseUrl: existing?.baseUrl ?? "",
    model: existing?.defaultModel ?? "",
  });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (apiKey.trim().length < 8) return void toast.error("请输入完整 API Key");
    const problem = endpointProblem({ provider, ...endpoint });
    if (problem) return void toast.error(problem);
    const { baseUrl, model } = endpoint;
    setSaving(true);
    const res = await apiSaveVaultCredential({ provider, apiKey, baseUrl, defaultModel: model });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    setApiKey("");
    toast.success("已保存");
    onChanged();
  }

  return { apiKey, setApiKey, endpoint, setEndpoint, saving, save };
}

function VaultForm(props: VaultFormProps) {
  const { apiKey, setApiKey, endpoint, setEndpoint, saving, save } = useVaultDraft(props);
  return (
    <>
      <EndpointFields provider={props.provider} {...endpoint} onEndpoint={setEndpoint} />
      <Field label="API Key">
        {(control) => (
          <div className="flex items-center gap-2">
            <Input
              {...control}
              type="password"
              maxLength={256}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
              className="font-mono"
            />
            <Button variant="primary" size="md" loading={saving} onClick={() => void save()}>
              <IconKey size={14} stroke={1.5} />
              <span>保存</span>
            </Button>
          </div>
        )}
      </Field>
    </>
  );
}
