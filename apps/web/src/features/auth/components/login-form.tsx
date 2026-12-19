"use client";

import { normalizeChinaPhone } from "@kanon/core";
import { IconArrowRight, IconLoader2 } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { adoptSessionOwner } from "@/shared/lib/account/account-local-data";
import { resolveSafeRedirect } from "@/shared/lib/account/safe-redirect";
import { loginAccount } from "../lib/auth-api";
import { LoginTotpField } from "./login-totp-field";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";

export interface LoginFormProps {
  nextPath?: string;
  phoneDigits: string;
  onPhoneChange: (next: string) => void;
  onSwitchToRegister: () => void;
}

function LoginSubmitFooter(props: {
  serverError: string | null;
  submitting: boolean;
  canSubmit: boolean;
  hint: string | null;
  onSwitchToRegister: () => void;
}) {
  return (
    <div className="space-y-6 pt-2">
      {props.hint && !props.serverError ? (
        <p id="login-hint" className="text-xs text-ink-secondary">
          {props.hint}
        </p>
      ) : null}
      {props.serverError ? (
        <p id="login-hint" role="alert" className="text-xs text-status-fail">
          {props.serverError}
        </p>
      ) : null}
      <button
        type="submit"
        aria-describedby={props.serverError || props.hint ? "login-hint" : undefined}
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
      <LoginLinks onSwitchToRegister={props.onSwitchToRegister} />
    </div>
  );
}

function useLoginSubmit(phoneDigits: string, nextPath?: string) {
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const hint = loginHint(phoneDigits, password, needsTotp, totpCode);
  const canSubmit = !hint && !submitting;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setServerError(null);
    const res = await loginAccount({
      phone: phoneDigits,
      password,
      totpCode: totpCode.trim() || undefined,
    });
    if (!res.ok) {
      setSubmitting(false);
      if (res.code === "TOTP_REQUIRED" || res.code === "INVALID_TOTP") setNeedsTotp(true);
      setServerError(res.error);
      return;
    }
    adoptSessionOwner(res.data.user.id);
    window.location.assign(resolveSafeRedirect(nextPath));
  }

  return {
    password,
    hint,
    resetPhone: () => {
      setServerError(null);
      setNeedsTotp(false);
      setTotpCode("");
    },
    setPassword,
    totpCode,
    setTotpCode,
    clearError: () => setServerError(null),
    needsTotp,
    submitting,
    serverError,
    canSubmit,
    onSubmit,
  };
}

export function LoginForm(props: LoginFormProps) {
  const st = useLoginSubmit(props.phoneDigits, props.nextPath);

  return (
    <>
      <h1 className="text-3xl font-normal tracking-tight text-ink-primary">欢迎回到 KANON</h1>
      <form
        aria-describedby={st.serverError ? "login-hint" : undefined}
        onSubmit={st.onSubmit}
        onChange={st.clearError}
        className="space-y-7"
        noValidate
      >
        <PhoneField
          value={props.phoneDigits}
          onChange={(value) => {
            st.resetPhone();
            props.onPhoneChange(value);
          }}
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
        {st.needsTotp ? (
          <LoginTotpField
            error={st.serverError}
            value={st.totpCode}
            disabled={st.submitting}
            onChange={st.setTotpCode}
            onReset={st.clearError}
          />
        ) : null}
        <LoginSubmitFooter
          serverError={st.serverError}
          submitting={st.submitting}
          hint={st.hint}
          canSubmit={st.canSubmit}
          onSwitchToRegister={props.onSwitchToRegister}
        />
      </form>
    </>
  );
}

function LoginLinks(props: Pick<LoginFormProps, "onSwitchToRegister">) {
  return (
    <>
      <details className="text-xs text-ink-secondary">
        <summary className="cursor-pointer">忘记密码？</summary>
        <p className="mt-2 leading-relaxed">
          目前不支持自助重置。请先查看浏览器或密码管理器中保存的登录信息，仍无法登录时请联系工作空间管理员。请勿提供密码或验证码。
        </p>
      </details>
      <div className="flex items-baseline justify-between gap-3 pt-1 text-xs">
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
    </>
  );
}

function loginHint(phoneDigits: string, password: string, needsTotp: boolean, totpCode: string) {
  if (!normalizeChinaPhone(phoneDigits)) return "请输入有效的 +86 手机号";
  if (!password) return "请输入密码";
  return needsTotp && !totpCode.trim() ? "请输入动态验证码或恢复码" : null;
}
