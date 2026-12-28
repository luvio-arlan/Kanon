"use client";

import { normalizeChinaPhone } from "@kanon/core";
import { type FormEvent, useState } from "react";
import { adoptSessionOwner } from "@/shared/lib/account/account-local-data";
import { resolveSafeRedirect } from "@/shared/lib/account/safe-redirect";
import { loginAccount } from "../lib/auth-api";
import { AuthFieldGroup } from "./auth-field";
import { AuthSubmit } from "./auth-submit";
import { LoginTotpField } from "./login-totp-field";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";

export interface LoginFormProps {
  nextPath?: string;
  phoneDigits: string;
  onPhoneChange: (next: string) => void;
}

const HINT_ID = "login-hint";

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

function LoginFields({ st, ...props }: LoginFormProps & { st: ReturnType<typeof useLoginSubmit> }) {
  return (
    <AuthFieldGroup>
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
        voice={4}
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
    </AuthFieldGroup>
  );
}

export function LoginForm(props: LoginFormProps) {
  const st = useLoginSubmit(props.phoneDigits, props.nextPath);

  return (
    <>
      <form
        aria-describedby={st.serverError ? HINT_ID : undefined}
        onSubmit={st.onSubmit}
        onChange={st.clearError}
        noValidate
      >
        <LoginFields {...props} st={st} />
        <AuthSubmit
          id={HINT_ID}
          label="进入工作台"
          hint={st.hint}
          serverError={st.serverError}
          submitting={st.submitting}
          canSubmit={st.canSubmit}
        />
      </form>
      <LoginLinks />
    </>
  );
}

function LoginLinks() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 text-xs">
      <div className="flex items-baseline justify-between gap-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="login-recovery"
          onClick={() => setOpen(!open)}
          className="cursor-pointer text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          忘记密码？
        </button>
        <a
          href="/sample/nvda"
          className="text-ink-secondary transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          免登录看示例档案
        </a>
      </div>
      <p id="login-recovery" hidden={!open} className="mt-3 leading-relaxed text-ink-secondary">
        目前不支持自助重置。请先查看浏览器或密码管理器中保存的登录信息，仍无法登录时请联系工作空间管理员。请勿提供密码或验证码。
      </p>
    </div>
  );
}

function loginHint(phoneDigits: string, password: string, needsTotp: boolean, totpCode: string) {
  if (!normalizeChinaPhone(phoneDigits)) return "请输入有效的 +86 手机号";
  if (!password) return "请输入密码";
  return needsTotp && !totpCode.trim() ? "请输入动态验证码或恢复码" : null;
}
