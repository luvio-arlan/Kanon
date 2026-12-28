"use client";

import {
  type ByokProvider,
  COMPATIBLE_PROVIDER_PRESETS,
  findCompatiblePreset,
  getDefaultModelId,
  OPENAI_COMPATIBLE_DEFAULT_BASE_URL,
} from "@kanon/core";
import { ButtonGroup, ButtonGroupItem, Field, Input } from "@kanon/ui";

export const PROVIDERS: ReadonlyArray<{ id: ByokProvider; label: string }> = [
  { id: "gemini", label: "Gemini" },
  { id: "anthropic", label: "Claude" },
  { id: "openai", label: "OpenAI" },
  { id: "openai_compatible", label: "兼容接口" },
];

export interface EndpointDraft {
  provider: ByokProvider;
  model: string;
  baseUrl: string;
}

export function endpointProblem({ provider, model, baseUrl }: EndpointDraft): string | null {
  if (provider !== "openai_compatible" || model.trim() || !baseUrl.trim()) return null;
  return findCompatiblePreset(baseUrl)?.model ? null : "请填写这家服务商的模型 ID";
}

export function ProviderPicker(p: { value: ByokProvider; onChange: (next: ByokProvider) => void }) {
  return (
    <ButtonGroup ariaLabel="模型服务商" equalWidth className="w-full">
      {PROVIDERS.map((item) => (
        <ButtonGroupItem
          key={item.id}
          size="sm"
          selected={p.value === item.id}
          onClick={() => p.onChange(item.id)}
        >
          {item.label}
        </ButtonGroupItem>
      ))}
    </ButtonGroup>
  );
}

function PresetPicker(p: { baseUrl: string; onPick: (baseUrl: string, model: string) => void }) {
  const current = findCompatiblePreset(p.baseUrl || OPENAI_COMPATIBLE_DEFAULT_BASE_URL);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-medium text-ink-secondary">常用服务商</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {COMPATIBLE_PROVIDER_PRESETS.map((preset) => {
          const selected = preset.id === current?.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={selected}
              onClick={() => p.onPick(preset.baseUrl, preset.model)}
              className={`h-10 cursor-pointer rounded-control border px-3 text-left text-sm transition-[background-color,border-color,color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none ${
                selected
                  ? "border-ink-primary bg-surface font-medium text-ink-primary"
                  : "border-hairline bg-surface text-ink-secondary hover:border-strong hover:text-ink-primary"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function EndpointFields(
  p: EndpointDraft & { onEndpoint: (next: { model: string; baseUrl: string }) => void },
) {
  const compatible = p.provider === "openai_compatible";
  const preset = compatible
    ? findCompatiblePreset(p.baseUrl || OPENAI_COMPATIBLE_DEFAULT_BASE_URL)
    : undefined;
  const fallbackModel = compatible ? preset?.model : getDefaultModelId(p.provider);
  return (
    <>
      {compatible ? (
        <PresetPicker
          baseUrl={p.baseUrl}
          onPick={(baseUrl, model) => p.onEndpoint({ baseUrl, model })}
        />
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="模型 ID"
          hint={fallbackModel ? `留空时使用 ${fallbackModel}` : "按服务商文档填写，区分大小写"}
        >
          {(control) => (
            <Input
              {...control}
              value={p.model}
              maxLength={100}
              onChange={(e) => p.onEndpoint({ model: e.target.value, baseUrl: p.baseUrl })}
              placeholder={fallbackModel || "厂商/模型名"}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="接口地址" hint={compatible ? "需兼容 OpenAI 接口" : "可选，留空使用官方地址"}>
          {(control) => (
            <Input
              {...control}
              value={p.baseUrl}
              maxLength={240}
              onChange={(e) => p.onEndpoint({ model: p.model, baseUrl: e.target.value })}
              placeholder={compatible ? OPENAI_COMPATIBLE_DEFAULT_BASE_URL : "https://"}
              className="font-mono"
            />
          )}
        </Field>
      </div>
    </>
  );
}
