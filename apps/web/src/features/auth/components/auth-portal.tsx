"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { buildAuthUrl } from "@/shared/lib/account/safe-redirect";
import { useAuthEntry } from "../lib/use-auth-entry";
import { type AuthMode, AuthShell } from "./auth-shell";
import { LoginForm } from "./login-form";
import { RegisterForm } from "./register-form";

export interface AuthPortalProps {
  initialMode: AuthMode;
  inviteRequired: boolean;
}

const TITLES: Record<AuthMode, string> = {
  login: "欢迎回到 KANON",
  register: "开通独立投研空间",
};

const AUTH_PANEL_VARIANTS: Variants = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir * 18,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir * -14,
    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
  }),
};

function syncBrowserAuthUrl(nextMode: AuthMode, nextPath?: string) {
  if (typeof window === "undefined") return;
  window.history.replaceState(null, "", buildAuthUrl(nextMode, nextPath));
  document.title =
    nextMode === "register" ? "注册独立空间 — KANON 卡农" : "登录工作台 — KANON 卡农";
}

function EasedHeight({ still, children }: { still: boolean; children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(() => setHeight(content.offsetHeight));
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={still ? { duration: 0 } : { duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="-mx-4 -mb-6 overflow-hidden"
    >
      <div ref={contentRef} className="relative px-4 pb-6">
        {children}
      </div>
    </motion.div>
  );
}

export function AuthPortal(props: AuthPortalProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const [mode, setMode] = useState<AuthMode>(props.initialMode);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [phoneDigits, setPhoneDigits] = useState("");
  const entry = useAuthEntry(props.inviteRequired);
  const handleModeChange = (next: AuthMode) => {
    if (next === mode) return;
    setDirection(next === "register" ? 1 : -1);
    setMode(next);
    syncBrowserAuthUrl(next, entry.nextPath);
  };
  return (
    <AuthShell mode={mode} onModeChange={handleModeChange}>
      <EasedHeight still={reducedMotion}>
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.div
            key={mode}
            custom={direction}
            variants={AUTH_PANEL_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            className="space-y-5"
          >
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              {TITLES[mode]}
            </h1>
            {mode === "login" ? (
              <LoginForm
                nextPath={entry.nextPath}
                phoneDigits={phoneDigits}
                onPhoneChange={setPhoneDigits}
              />
            ) : (
              <RegisterForm
                phoneDigits={phoneDigits}
                onPhoneChange={setPhoneDigits}
                inviteRequired={entry.inviteRequired}
                inviteCode={entry.inviteCode}
                nextPath={entry.nextPath}
                onInviteCodeChange={entry.setInviteCode}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </EasedHeight>
    </AuthShell>
  );
}
