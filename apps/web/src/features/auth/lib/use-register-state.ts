"use client";

import { evaluatePasswordStrength, normalizeChinaPhone } from "@kanon/core";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { registerAccount } from "./auth-api";

export interface RegisterFormDraft {
  displayName: string;
  password: string;
  confirmPassword: string;
}

const INCOMPLETE_FORM_ERROR = "请填写有效 +86 手机号，并设置含字母、数字与符号的 8–24 位密码。";

/** `inviteCode` is `null` when signup is open; otherwise the invite field's current value. */
export function useRegisterState(phoneDigits: string, inviteCode: string | null) {
  const [draft, setDraft] = useState<RegisterFormDraft>({
    displayName: "",
    password: "",
    confirmPassword: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const updateField = <K extends keyof RegisterFormDraft>(key: K, val: RegisterFormDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const canSubmit =
    (inviteCode === null || inviteCode.trim().length > 0) &&
    normalizeChinaPhone(phoneDigits) !== null &&
    evaluatePasswordStrength(draft.password).isValid &&
    draft.password.length > 0 &&
    draft.password === draft.confirmPassword &&
    !submitting;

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
    toast.success(`欢迎加入 KANON，${res.data.user.displayName}`);
    window.location.assign(res.data.redirectTo);
  }

  return { draft, updateField, submitting, serverError, canSubmit, onSubmit };
}
