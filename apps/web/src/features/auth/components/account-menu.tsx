"use client";

import type { PublicUser } from "@kanon/core";
import { ActionMenu, type ActionMenuItem, cn } from "@kanon/ui";
import { IconArrowUpRight, IconChevronDown, IconLogout, IconShieldLock } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signOutAndClearLocalData } from "@/shared/lib/account/account-local-data";
import { logoutAccount } from "../lib/auth-api";

const OFFICIAL_SITE_URL = "https://kanon.hk";

export interface AccountMenuProps {
  currentUser: PublicUser;
  collapsed?: boolean;
  sidebar?: boolean;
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
      {displayName.slice(0, 1)}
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

export function AccountMenu({
  currentUser,
  collapsed = false,
  sidebar = false,
  onOpenAccountSettings,
}: AccountMenuProps) {
  const router = useRouter();

  async function handleSignOut() {
    const res = await signOutAndClearLocalData(logoutAccount);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("已安全退出账号");
    router.push("/login");
    router.refresh();
  }

  const triggerCls = sidebar
    ? collapsed
      ? "h-10 w-10 justify-center px-0"
      : "h-11 w-full justify-between px-3"
    : "h-9 px-3";

  return (
    <ActionMenu
      ariaLabel="当前登录账号菜单"
      placement={sidebar ? "top start" : "bottom end"}
      items={buildMemberMenuItems(() => void handleSignOut(), onOpenAccountSettings)}
      triggerClassName={cn(triggerCls)}
      trigger={
        <AccountTriggerContent displayName={currentUser.displayName} collapsed={collapsed} />
      }
    />
  );
}
