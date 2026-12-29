"use client";

import type { PublicUser } from "@kanon/core";
import {
  ActionMenu,
  type ActionMenuItem,
  cn,
  SidebarIconButton,
  SidebarThemeSwitch,
} from "@kanon/ui";
import {
  IconArrowUpRight,
  IconChevronDown,
  IconLogout,
  IconSettings,
  IconShieldLock,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signOutAndClearLocalData } from "@/shared/lib/account/account-local-data";
import { flushBeforeSignOut } from "@/shared/lib/autosave/sign-out";
import { clearPendingUsage } from "@/shared/lib/usage-tracker";
import { logoutAccount } from "../lib/auth-api";

const OFFICIAL_SITE_URL = "https://kanon.hk";

interface AccountMenuProps {
  currentUser: PublicUser;
  collapsed: boolean;
  onOpenAccountSettings?: () => void;
}

function buildMemberMenuItems(
  onLogout: () => void,
  onOpenAccountSettings?: () => void,
): ActionMenuItem[] {
  return [
    ...(onOpenAccountSettings
      ? [
          {
            id: "account",
            label: "账号安全与 MCP 令牌",
            icon: <IconShieldLock size={15} stroke={1.5} />,
            onSelect: onOpenAccountSettings,
          },
        ]
      : []),
    {
      id: "official",
      label: "访问品牌官网 kanon.hk",
      icon: <IconArrowUpRight size={15} stroke={1.5} />,
      onSelect: () => window.open(OFFICIAL_SITE_URL, "_blank", "noopener,noreferrer"),
    },
    {
      id: "logout",
      label: "退出当前账号",
      tone: "danger",
      icon: <IconLogout size={15} stroke={1.5} />,
      onSelect: onLogout,
    },
  ];
}

function AccountTriggerContent({
  displayName,
  collapsed,
}: {
  displayName: string;
  collapsed: boolean;
}) {
  const avatar = (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-badge border border-hairline bg-titanium text-xs font-semibold text-ink-primary shadow-button">
      {new Intl.Segmenter("zh", { granularity: "grapheme" })
        .segment(displayName.trim())
        .containing(0)?.segment ?? "研"}
    </span>
  );
  if (collapsed) return avatar;
  return (
    <span className="inline-flex min-w-0 flex-1 items-center justify-between gap-2">
      <span className="inline-flex min-w-0 items-center gap-2.5 text-sm font-medium text-ink-primary">
        {avatar}
        <span className="truncate">{displayName}</span>
      </span>
      <IconChevronDown
        size={14}
        stroke={1.5}
        className="kanon-chevron shrink-0 text-ink-muted transition-transform duration-150 ease-[var(--ease-kanon)]"
      />
    </span>
  );
}

function AccountMenu({ currentUser, collapsed, onOpenAccountSettings }: AccountMenuProps) {
  const router = useRouter();

  async function handleSignOut() {
    if (!window.confirm("退出当前账号？本机保存的密钥和草稿将被清除。")) return;
    if (!(await flushBeforeSignOut()))
      return void toast.error("草稿未同步，已暂停退出。请先检查并保存当前步骤。");
    const res = await signOutAndClearLocalData(logoutAccount);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    clearPendingUsage();
    router.push("/login");
    router.refresh();
  }

  const triggerCls = collapsed
    ? "h-9 w-9 justify-center border-transparent bg-transparent px-0 shadow-none"
    : "h-9 w-full justify-between border-transparent bg-transparent px-1.5 shadow-none hover:bg-surface/70";

  return (
    <ActionMenu
      ariaLabel="当前登录账号菜单"
      placement="top start"
      items={buildMemberMenuItems(() => void handleSignOut(), onOpenAccountSettings)}
      triggerClassName={triggerCls}
      trigger={
        <AccountTriggerContent displayName={currentUser.displayName} collapsed={collapsed} />
      }
    />
  );
}

export function SidebarAccountBar(p: {
  currentUser: PublicUser;
  collapsed: boolean;
  settingsLabel: string;
  onOpenSettings: (tab: "general" | "account") => void;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1 py-3",
        p.collapsed ? "flex-col px-2" : "px-3",
      )}
    >
      <div className={p.collapsed ? "order-last" : "min-w-0 flex-1"}>
        <AccountMenu
          currentUser={p.currentUser}
          collapsed={p.collapsed}
          onOpenAccountSettings={() => p.onOpenSettings("account")}
        />
      </div>
      <SidebarThemeSwitch collapsed />
      <SidebarIconButton
        label={p.settingsLabel}
        icon={<IconSettings size={17} stroke={1.5} />}
        onClick={() => p.onOpenSettings("general")}
      />
    </div>
  );
}
