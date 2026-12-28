"use client";

import { KANON_TAB_TRANSITION } from "@kanon/ui";
import { motion } from "framer-motion";
import { type FocusEvent, type ReactNode, useState } from "react";
import { ThemeOrbButton } from "@/shared/components/theme-orb-button";
import { AuthStage } from "./auth-stage";

export type AuthMode = "login" | "register";

export interface AuthShellProps {
  mode: AuthMode;
  onModeChange: (next: AuthMode) => void;
  children: ReactNode;
}

const TABS: readonly { key: AuthMode; label: string }[] = [
  { key: "login", label: "登录" },
  { key: "register", label: "注册" },
];

function AuthModeTabs({ mode, onModeChange }: Pick<AuthShellProps, "mode" | "onModeChange">) {
  return (
    <div
      role="tablist"
      aria-label="账号模式"
      className="grid grid-cols-2 rounded-pill bg-muted p-1 shadow-input"
    >
      {TABS.map((tab) => {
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
            className={`relative h-9 cursor-pointer rounded-pill text-sm font-medium transition-colors duration-200 ease-[var(--ease-kanon)] ${
              active ? "text-ink-primary" : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {active ? (
              <motion.span
                layoutId="auth-mode-pill"
                transition={KANON_TAB_TRANSITION}
                className="pointer-events-none absolute inset-0 rounded-pill bg-surface shadow-pill-active dark:bg-titanium"
              />
            ) : null}
            <span className="relative">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function readVoice(event: FocusEvent<HTMLElement>): number | null {
  const field = event.target.closest<HTMLElement>("[data-voice]");
  return field ? Number(field.dataset.voice) : null;
}

export function AuthShell({ mode, onModeChange, children }: AuthShellProps) {
  const [voice, setVoice] = useState<number | null>(null);
  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-canvas lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(30rem,44%)]">
      <AuthStage voice={voice} scene={mode} />
      <div className="absolute top-4 right-4 z-10 lg:fixed lg:top-6 lg:right-6">
        <ThemeOrbButton />
      </div>
      <main
        onFocus={(event) => setVoice(readVoice(event))}
        onBlur={() => setVoice(null)}
        className="relative -mt-6 flex flex-1 justify-center rounded-t-sheet bg-surface lg:mt-0 lg:min-h-dvh lg:items-center lg:rounded-none lg:bg-transparent lg:px-8 lg:py-3"
      >
        <div
          data-stage-quiet
          className="w-full max-w-[448px] px-6 pt-6 pb-10 lg:rounded-sheet lg:bg-surface lg:px-8 lg:pt-7 lg:pb-8 lg:shadow-overlay"
        >
          <AuthModeTabs mode={mode} onModeChange={onModeChange} />
          <div role="tabpanel" id="auth-content" aria-labelledby={`mode-${mode}`} className="mt-6">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
