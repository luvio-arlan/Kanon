"use client";

import { normalizeChinaPhone } from "@kanon/core";
import { KANON_TRANSITION_FAST } from "@kanon/ui";
import { IconArrowRight, IconLoader2 } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { loginAccount } from "../lib/auth-api";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";

export interface LoginFormProps {
  nextPath?: string;
  phoneDigits: string;
  onPhoneChange: (next: string) => void;
  onSwitchToRegister: () => void;
}

function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function resolveSafeRedirect(nextPath?: string): string {
  if (!nextPath?.startsWith("/") || nextPath.startsWith("//")) return "/";
  if (nextPath.includes("\\") || hasControlChar(nextPath)) return "/";
  return nextPath;
}

function LoginSubmitFooter(props: {
  serverError: string | null;
  submitting: boolean;
  canSubmit: boolean;
  onSwitchToRegister: () => void;
}) {
  return (
    <div className="space-y-6 pt-2">
      {props.serverError ? (
        <p role="alert" className="text-xs text-status-fail">
          {props.serverError}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={!props.canSubmit}
        className="kanon-cta-sheen group inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink-primary px-6 text-sm font-medium text-ink-inverse shadow-button-primary transition-[filter,opacity,background-color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none hover:brightness-[1.08] active:brightness-95 disabled:cursor-not-allowed disabled:opacity-35"
      >
        {props.submitting ? <IconLoader2 size={15} stroke={1.5} className="animate-spin" /> : null}
        <span>进入工作台</span>
        {!props.submitting ? (
          <IconArrowRight
            size={15}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none group-hover:translate-x-0.5"
          />
        ) : null}
      </button>
      <div className="flex items-center justify-between gap-3 pt-1 text-xs">
        <button
          type="button"
          onClick={props.onSwitchToRegister}
          className="cursor-pointer text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          创建新账号
        </button>
        <a
          className="text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
          href="/sample/nvda"
        >
          免登录看示例档案
        </a>
      </div>
    </div>
  );
}

function useLoginSubmit(phoneDigits: string, nextPath?: string) {
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const canSubmit = normalizeChinaPhone(phoneDigits) !== null && password.length > 0 && !submitting;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) {
      setServerError("请输入有效的 +86 手机号与密码。");
      return;
    }
    setSubmitting(true);
    setServerError(null);
    const res = await loginAccount({
      phone: phoneDigits,
      password,
      ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
    });
    if (!res.ok) {
      setSubmitting(false);
      if (res.code === "TOTP_REQUIRED" || res.code === "INVALID_TOTP") setNeedsTotp(true);
      setServerError(res.error);
      return;
    }
    toast.success(`欢迎回来，${res.data.user.displayName}`);
    window.location.assign(resolveSafeRedirect(nextPath));
  }

  return {
    password,
    setPassword,
    totpCode,
    setTotpCode,
    needsTotp,
    submitting,
    serverError,
    canSubmit,
    onSubmit,
  };
}

function LoginTotpField(p: {
  open: boolean;
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {p.open ? (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={KANON_TRANSITION_FAST}
          className="overflow-hidden"
        >
          <div className="space-y-2 pt-1">
            <label htmlFor="login-totp" className="block text-xs tracking-wide text-ink-secondary">
              两步验证码 / 恢复码
            </label>
            <div className="group relative flex h-12 items-center border-b border-strong transition-colors duration-200 hover:border-ink-primary/40">
              <input
                id="login-totp"
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                maxLength={16}
                value={p.value}
                onChange={(e) => p.onChange(e.target.value.slice(0, 16))}
                placeholder="输入 6 位动态验证码或恢复码"
                disabled={p.disabled}
                className="kanon-input-canvas h-full w-full min-w-0 bg-transparent font-mono text-base tracking-[0.18em] text-ink-primary tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-ink-muted/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] origin-left scale-x-0 bg-accent-coral transition-transform duration-300 ease-[var(--ease-kanon)] motion-reduce:transition-none group-focus-within:scale-x-100"
              />
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function LoginForm(props: LoginFormProps) {
  const st = useLoginSubmit(props.phoneDigits, props.nextPath);

  return (
    <>
      <h1 className="text-3xl font-normal tracking-tight text-ink-primary">欢迎回到 KANON</h1>
      <form onSubmit={st.onSubmit} className="space-y-7" noValidate>
        <PhoneField
          value={props.phoneDigits}
          onChange={props.onPhoneChange}
          disabled={st.submitting}
        />
        <PasswordField
          label="密码"
          value={st.password}
          onChange={st.setPassword}
          autoComplete="current-password"
          placeholder="输入登录密码"
          disabled={st.submitting}
        />
        <LoginTotpField
          open={st.needsTotp}
          value={st.totpCode}
          disabled={st.submitting}
          onChange={st.setTotpCode}
        />
        <LoginSubmitFooter
          serverError={st.serverError}
          submitting={st.submitting}
          canSubmit={st.canSubmit}
          onSwitchToRegister={props.onSwitchToRegister}
        />
      </form>
    </>
  );
}
