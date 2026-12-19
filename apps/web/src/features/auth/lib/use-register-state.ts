"use client";

import { evaluatePasswordStrength, normalizeChinaPhone, PASSWORD_RULE_HINT } from "@kanon/core";
import { type FormEvent, useState } from "react";

import { adoptSessionOwner } from "@/shared/lib/account/account-local-data";
import { resolveSafeRedirect } from "@/shared/lib/account/safe-redirect";
import { registerAccount } from "./auth-api";

export interface RegisterFormDraft {
  displayName: string;
  password: string;
  confirmPassword: string;
}

const EMPTY_REGISTER_DRAFT: RegisterFormDraft = {
  displayName: "",
  password: "",
  confirmPassword: "",
};

function registerHint(draft: RegisterFormDraft, phone: string, invite: string | null) {
  if (invite?.trim() === "") return "请输入邀请码";
  if (!normalizeChinaPhone(phone)) return "请输入有效的 +86 手机号";
  if (!evaluatePasswordStrength(draft.password).isValid) return PASSWORD_RULE_HINT;
  if (!draft.confirmPassword) return "请再次输入密码";
  if (draft.confirmPassword !== draft.password) return "请核对两次输入的密码";
  return null;
}

export function useRegisterState(
  phoneDigits: string,
  inviteCode: string | null,
  nextPath?: string,
) {
  const [draft, setDraft] = useState<RegisterFormDraft>(EMPTY_REGISTER_DRAFT);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setServerError] = useState<{ error: string; code?: string } | null>(null);

  const updateField = (key: keyof RegisterFormDraft, val: string) =>
    setDraft((prev) => ({ ...prev, [key]: val }));

  const hint = registerHint(draft, phoneDigits, inviteCode);
  const canSubmit = !hint && !submitting;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setServerError(null);
    const res = await registerAccount({
      phone: phoneDigits,
      displayName: draft.displayName.trim() || undefined,
      password: draft.password,
      confirmPassword: draft.confirmPassword,
      seedStarterWorkspace: false,
      inviteCode: inviteCode?.trim() || undefined,
    });
    if (!res.ok) {
      setSubmitting(false);
      setServerError(res);
      return;
    }
    adoptSessionOwner(res.data.user.id);
    window.location.assign(resolveSafeRedirect(nextPath, resolveSafeRedirect(res.data.redirectTo)));
  }

  return {
    draft,
    hint,
    clearError: () => setServerError(null),
    updateField,
    submitting,
    serverError: failure?.error ?? null,
    phoneError: failure?.code === "PHONE_EXISTS",
    inviteError: failure?.code === "INVITE_INVALID" || failure?.code === "INVITE_REQUIRED",
    canSubmit,
    onSubmit,
  };
}
