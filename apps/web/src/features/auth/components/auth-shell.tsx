"use client";

import { KANON_TAB_TRANSITION, KanonMark, Tooltip } from "@kanon/ui";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { AuthMonolithStage } from "./auth-monolith-stage";

const OFFICIAL_SITE_URL = "https://kanon.hk";

export type AuthMode = "login" | "register";

export interface AuthShellProps {
  mode: AuthMode;
  onModeChange: (next: AuthMode) => void;
  children: ReactNode;
}

function AuthTopBar() {
  return (
    <header className="flex h-16 items-center justify-between px-6 sm:px-12 lg:justify-end">
      <Tooltip content="返回 KANON 官网">
        <a
          href={OFFICIAL_SITE_URL}
          aria-label="返回 KANON 官网"
          className="inline-flex items-center gap-3 text-ink-primary transition-opacity duration-150 ease-[var(--ease-kanon)] hover:opacity-75 lg:hidden"
        >
          <KanonMark size={22} accent />
          <span className="text-sm font-medium tracking-[0.24em]">KANON</span>
        </a>
      </Tooltip>
      <div className="flex items-center gap-3">
        <ThemeOrbButton />
      </div>
    </header>
  );
}

function AuthModeTabs({
  mode,
  onModeChange,
}: {
  mode: AuthMode;
  onModeChange: (next: AuthMode) => void;
}) {
  const tabs: { key: AuthMode; label: string }[] = [
    { key: "login", label: "登录" },
    { key: "register", label: "注册" },
  ];

  return (
    <div
      role="tablist"
      aria-label="账号模式"
      className="flex items-center gap-8 border-b border-hairline"
    >
      {tabs.map((tab) => {
        const active = tab.key === mode;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`mode-${tab.key}`}
            aria-controls="auth-content"
            aria-selected={active}
            onClick={() => onModeChange(tab.key)}
            className={`relative cursor-pointer rounded-badge pb-3 text-sm transition-colors duration-200 ease-[var(--ease-kanon)] focus:outline-none focus-visible:outline-none focus-visible:ring-[1.5px] focus-visible:ring-accent-coral/70 focus-visible:ring-offset-4 focus-visible:ring-offset-canvas ${
              active ? "font-medium text-ink-primary" : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {tab.label}
            {active ? (
              <motion.span
                layoutId="auth-mode-inkbar"
                transition={KANON_TAB_TRANSITION}
                className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] bg-accent-coral"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function AuthShell({ mode, onModeChange, children }: AuthShellProps) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-canvas lg:grid-cols-12">
      <AuthMonolithStage />
      <div className="flex flex-col lg:col-span-6">
        <AuthTopBar />
        <main className="flex flex-1 items-start justify-center px-6 pb-14 pt-[clamp(48px,15vh,148px)] sm:px-12">
          <div className="w-full max-w-[380px]">
            <AuthModeTabs mode={mode} onModeChange={onModeChange} />
            <div
              role="tabpanel"
              id="auth-content"
              aria-labelledby={`mode-${mode}`}
              className="relative mt-8 overflow-x-clip"
            >
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
