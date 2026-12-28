"use client";

import { Button, cn, Input } from "@kanon/ui";
import { IconArrowRight } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import type { McpConnectionsState } from "../../lib/use-mcp-connections";

const PRESETS = [
  { name: "Notion", detail: "研究笔记", url: "https://mcp.notion.com/mcp" },
  { name: "Daloopa", detail: "财务模型数据", url: "https://mcp.daloopa.com/server/mcp" },
  { name: "Morningstar", detail: "研究与估值", url: "https://mcp.morningstar.com/mcp" },
  { name: "FactSet", detail: "机构数据", url: "https://mcp.factset.com/mcp" },
  { name: "Fiscal.ai", detail: "财报与 KPI", url: "https://api.fiscal.ai/mcp" },
] as const;

const EMPTY = { name: "", url: "", token: "" };

function nameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^(?:mcp|api)\./, "").slice(0, 40);
  } catch (err) {
    void err;
    return "";
  }
}

function PresetPicker(p: {
  taken: ReadonlySet<string>;
  selected: string;
  onPick: (preset: { name: string; url: string }) => void;
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <legend className="sr-only">常用服务</legend>
      {PRESETS.filter((preset) => !p.taken.has(preset.url)).map((preset) => (
        <button
          key={preset.url}
          type="button"
          aria-pressed={p.selected === preset.url}
          onClick={() => p.onPick({ name: preset.name, url: preset.url })}
          className={cn(
            "cursor-pointer rounded-control border px-3.5 py-2.5 text-left transition-colors",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral",
            p.selected === preset.url
              ? "border-voice-3 bg-voice-soft-3"
              : "border-hairline bg-surface hover:border-strong",
          )}
        >
          <span className="block text-sm font-medium text-ink-primary">{preset.name}</span>
          <span className="block text-xs text-ink-muted">{preset.detail}</span>
        </button>
      ))}
    </fieldset>
  );
}

function ConnectFields({
  draft,
  busy,
  onChange,
}: {
  draft: typeof EMPTY;
  busy: boolean;
  onChange: (patch: Partial<typeof EMPTY>) => void;
}) {
  return (
    <>
      <Input
        value={draft.url}
        required
        type="url"
        maxLength={500}
        aria-label="MCP 服务地址"
        placeholder="或填写任意 MCP 服务地址，https://"
        onChange={(event) => onChange({ url: event.target.value })}
      />
      <div className="flex flex-wrap gap-2">
        <Input
          value={draft.name}
          maxLength={40}
          aria-label="连接名称"
          placeholder="名称（可不填）"
          className="min-w-[140px] flex-1"
          onChange={(event) => onChange({ name: event.target.value })}
        />
        <Input
          value={draft.token}
          type="password"
          autoComplete="off"
          maxLength={4096}
          aria-label="访问令牌"
          placeholder="访问令牌（用账号登录则不填）"
          className="min-w-[200px] flex-[2]"
          onChange={(event) => onChange({ token: event.target.value })}
        />
        <Button type="submit" variant="primary" loading={busy}>
          <span>接入</span>
          <IconArrowRight size={15} stroke={1.5} />
        </Button>
      </div>
    </>
  );
}

export function McpConnectForm({ state }: { state: McpConnectionsState }) {
  const [draft, setDraft] = useState(EMPTY);
  const taken = new Set(state.connections.map((item) => item.url));
  const full = state.limit !== null && state.connections.length >= state.limit;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const url = draft.url.trim();
    const saved = await state.connect({
      name: draft.name.trim() || nameFromUrl(url),
      url,
      token: draft.token.trim() || undefined,
    });
    if (saved) setDraft(EMPTY);
  }

  if (full)
    return (
      <p className="px-3 text-xs text-ink-muted">
        已接入 {state.limit} 个服务，移除一个后可以再添加
      </p>
    );
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      <PresetPicker
        taken={taken}
        selected={draft.url}
        onPick={(preset) => setDraft({ ...preset, token: "" })}
      />
      <ConnectFields
        draft={draft}
        busy={state.busyId === "new"}
        onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
      />
    </form>
  );
}
