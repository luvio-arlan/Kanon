"use client";

import { evaluatePasswordStrength, normalizeChinaPhone, PASSWORD_RULE_HINT } from "@kanon/core";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { adoptSessionOwner } from "@/shared/lib/account/account-local-data";
import { resolveSafeRedirect } from "@/shared/lib/account/safe-redirect";
import { registerAccount } from "./auth-api";

export interface RegisterFormDraft {
  displayName: string;
  password: string;
  confirmPassword: string;
}

const INCOMPLETE_FORM_ERROR = `请填写有效 +86 手机号，并设置密码（${PASSWORD_RULE_HINT}）。`;

const EMPTY_REGISTER_DRAFT: RegisterFormDraft = {
  displayName: "",
  password: "",
  confirmPassword: "",
};

function isRegisterFormComplete(
  draft: RegisterFormDraft,
  phoneDigits: string,
  inviteCode: string | null,
): boolean {
  return (
    (inviteCode === null || inviteCode.trim().length > 0) &&
    normalizeChinaPhone(phoneDigits) !== null &&
    evaluatePasswordStrength(draft.password).isValid &&
    draft.password.length > 0 &&
    draft.password === draft.confirmPassword
  );
}

export function useRegisterState(
  phoneDigits: string,
  inviteCode: string | null,
  nextPath?: string,
) {
  const [draft, setDraft] = useState<RegisterFormDraft>(EMPTY_REGISTER_DRAFT);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const updateField = <K extends keyof RegisterFormDraft>(key: K, val: RegisterFormDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const canSubmit = isRegisterFormComplete(draft, phoneDigits, inviteCode) && !submitting;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) {
      setServerError(inviteCode?.trim() === "" ? "仅限邀请注册。" : INCOMPLETE_FORM_ERROR);
      return;
    }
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
      setServerError(res.error);
      return;
    }
    adoptSessionOwner(res.data.user.id);
    toast.success(`欢迎加入 KANON，${res.data.user.displayName}`);
    window.location.assign(resolveSafeRedirect(nextPath, resolveSafeRedirect(res.data.redirectTo)));
  }

  return { draft, updateField, submitting, serverError, canSubmit, onSubmit };
}
