"use client";

import type { ByokProvider, LocalByokConfig, PublicUser } from "@kanon/core";
import { SettingsDialogShell, type SettingsNavTab } from "@kanon/ui";
import {
  IconActivity,
  IconAdjustmentsHorizontal,
  IconDatabaseExport,
  IconGauge,
  IconPlugConnected,
  IconShieldLock,
  IconSparkles,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  type KeyPersistence,
  readByokConfig,
  readByokPersistence,
  writeByokConfig,
} from "@/shared/lib/client-provider-storage";
import { AccountSecurityPane } from "./account/account-security-pane";
import { PROVIDERS } from "./engine-endpoint-fields";
import { McpPane } from "./mcp/mcp-pane";
import { PlanPane } from "./plan/plan-pane";
import { EngineSettingsPane } from "./settings-engine-pane";
import { MarketSettingsPane } from "./settings-market-pane";
import { DataArchivePane, GeneralSettingsPane, type SettingsThesisContext } from "./settings-panes";

export type SettingsTabId = "general" | "market" | "data" | "engine" | "account" | "mcp" | "plan";

export interface AiSettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  currentUser?: PublicUser;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
  thesisContext?: SettingsThesisContext;
  refreshingPrices?: boolean;
  onRefreshPrices?: () => void;
  onOpenImport?: () => void;
  onRequestDelete?: () => void;
}

const TABS: readonly SettingsNavTab<SettingsTabId>[] = [
  {
    id: "general",
    label: "常规与纪律",
    icon: <IconAdjustmentsHorizontal size={17} stroke={1.5} />,
  },
  { id: "market", label: "行情接口", icon: <IconActivity size={17} stroke={1.5} /> },
  { id: "engine", label: "投研引擎", icon: <IconSparkles size={17} stroke={1.5} /> },
  { id: "mcp", label: "MCP 服务", icon: <IconPlugConnected size={17} stroke={1.5} /> },
  { id: "plan", label: "方案与用量", icon: <IconGauge size={17} stroke={1.5} /> },
  { id: "account", label: "账号安全", icon: <IconShieldLock size={17} stroke={1.5} /> },
  { id: "data", label: "数据与归档", icon: <IconDatabaseExport size={17} stroke={1.5} /> },
];

const TITLES: Record<SettingsTabId, string> = {
  general: "常规与投研纪律",
  market: "实时盘前/盘后行情接口",
  engine: "智能投研引擎与自定义模型",
  mcp: "MCP 服务",
  plan: "方案与用量",
  account: "账号身份与设备安全",
  data: "数据导入与归档",
};

function buildByokDraft(
  provider: ByokProvider,
  apiKey: string,
  model: string,
  baseUrl: string,
): LocalByokConfig | null {
  const trimmed = apiKey.trim();
  if (!trimmed) return null;
  return {
    provider,
    apiKey: trimmed,
    ...(model.trim() ? { model: model.trim() } : {}),
    ...(baseUrl.trim() ? { baseUrl: baseUrl.trim() } : {}),
  };
}

function readInitialDraft() {
  const saved = readByokConfig();
  return {
    activeProvider: saved?.provider ?? null,
    provider: (saved?.provider ?? "gemini") as ByokProvider,
    apiKey: saved?.apiKey ?? "",
    model: saved?.model ?? "",
    baseUrl: saved?.baseUrl ?? "",
  };
}

const EMPTY_BYOK_DRAFT = {
  provider: "gemini" as ByokProvider,
  apiKey: "",
  model: "",
  baseUrl: "",
};

const RESTORED_MESSAGE = "已恢复后台托管默认引擎";

function providerLabel(id: ByokProvider) {
  return PROVIDERS.find((item) => item.id === id)?.label ?? id;
}

function persistByok(next: LocalByokConfig | null, persistence: KeyPersistence): boolean {
  if (writeByokConfig(next, persistence)) return true;
  toast.error("浏览器存储不可用，密钥未保存");
  return false;
}

function useByokModalState(
  open: boolean,
  initialTab: SettingsTabId | undefined,
  onChanged?: () => void,
) {
  const [tab, setTab] = useState<SettingsTabId>(initialTab ?? "general");
  const [draft, setDraft] = useState(EMPTY_BYOK_DRAFT);
  const [activeProvider, setActiveProvider] = useState<ByokProvider | null>(null);
  const [persistence, setPersistence] = useState<KeyPersistence>("local");

  useEffect(() => {
    if (!open) return;
    if (initialTab) setTab(initialTab);
    const { activeProvider: active, ...rest } = readInitialDraft();
    setActiveProvider(active);
    setDraft(rest);
    setPersistence(readByokPersistence());
  }, [open, initialTab]);

  function commit(next: LocalByokConfig | null, msg: string) {
    if (!persistByok(next, persistence)) return;
    setActiveProvider(next?.provider ?? null);
    if (!next) setDraft((prev) => ({ ...prev, apiKey: "", model: "", baseUrl: "" }));
    toast.success(msg);
    onChanged?.();
  }

  return {
    tab,
    setTab,
    ...draft,
    activeProvider,
    persistence,
    setPersistence,
    patch: (next: Partial<typeof draft>) => setDraft((prev) => ({ ...prev, ...next })),
    switchProvider: (provider: ByokProvider) => {
      const { activeProvider: saved, ...rest } = readInitialDraft();
      setDraft(saved === provider ? rest : { ...EMPTY_BYOK_DRAFT, provider });
    },
    clear: () => commit(null, RESTORED_MESSAGE),
    save: () => {
      const next = buildByokDraft(draft.provider, draft.apiKey, draft.model, draft.baseUrl);
      commit(next, next ? `已启用自有密钥 · ${providerLabel(next.provider)}` : RESTORED_MESSAGE);
    },
  };
}

function SettingsTabBody(p: {
  props: AiSettingsModalProps;
  byok: ReturnType<typeof useByokModalState>;
}) {
  const { props, byok } = p;
  if (byok.tab === "general") {
    return (
      <GeneralSettingsPane
        refreshingPrices={props.refreshingPrices}
        onRefreshPrices={props.onRefreshPrices}
      />
    );
  }
  if (byok.tab === "market") return <MarketSettingsPane onChanged={props.onChanged} />;
  if (byok.tab === "account") return <AccountSecurityPane currentUser={props.currentUser} />;
  if (byok.tab === "mcp") return <McpPane />;
  if (byok.tab === "plan") return <PlanPane />;
  if (byok.tab === "data") {
    return (
      <DataArchivePane
        thesis={props.thesisContext}
        onOpenImport={props.onOpenImport}
        onRequestDelete={props.onRequestDelete}
        onClose={() => props.onOpenChange(false)}
      />
    );
  }
  return (
    <EngineSettingsPane
      provider={byok.provider}
      apiKey={byok.apiKey}
      model={byok.model}
      baseUrl={byok.baseUrl}
      activeProvider={byok.activeProvider}
      persistence={byok.persistence}
      onPersistence={byok.setPersistence}
      onProvider={byok.switchProvider}
      onApiKey={(apiKey) => byok.patch({ apiKey })}
      onEndpoint={byok.patch}
      onClear={byok.clear}
      onSave={byok.save}
    />
  );
}

export function AiSettingsModal(props: AiSettingsModalProps) {
  const byok = useByokModalState(props.open, props.initialTab, props.onChanged);
  return (
    <SettingsDialogShell
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={TITLES[byok.tab]}
      tabs={TABS}
      activeTab={byok.tab}
      onSelectTab={byok.setTab}
    >
      <SettingsTabBody props={props} byok={byok} />
    </SettingsDialogShell>
  );
}
