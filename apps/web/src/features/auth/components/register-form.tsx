"use client";

import { PASSWORD_RULE_HINT } from "@kanon/core";
import { useId } from "react";
import { useRegisterState } from "../lib/use-register-state";
import {
  AUTH_INPUT_CLASS,
  AuthField,
  AuthFieldGroup,
  AuthFieldNote,
  type AuthVoice,
} from "./auth-field";
import { AuthSubmit } from "./auth-submit";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";

export interface RegisterFormProps {
  phoneDigits: string;
  onPhoneChange: (next: string) => void;
  inviteRequired: boolean;
  inviteCode: string;
  nextPath?: string;
  onInviteCodeChange: (next: string) => void;
}

const HINT_ID = "register-hint";

function TextField(props: {
  label: string;
  voice: AuthVoice;
  note?: string;
  invalid?: boolean;
  figure?: boolean;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  maxLength: number;
  placeholder: string;
}) {
  const id = useId();
  return (
    <AuthField
      id={id}
      label={props.label}
      voice={props.voice}
      invalid={props.invalid}
      note={props.note ? <AuthFieldNote>{props.note}</AuthFieldNote> : null}
    >
      <input
        id={id}
        aria-invalid={props.invalid}
        aria-describedby={props.invalid ? HINT_ID : undefined}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        maxLength={props.maxLength}
        disabled={props.disabled}
        placeholder={props.placeholder}
        autoComplete="off"
        spellCheck={false}
        className={`${AUTH_INPUT_CLASS} ${props.figure ? "font-figure tabular-nums" : ""}`}
      />
    </AuthField>
  );
}

function InviteField(props: {
  value: string;
  onChange: (next: string) => void;
  invalid: boolean;
  disabled: boolean;
}) {
  return (
    <TextField
      {...props}
      label="邀请码"
      voice={1}
      figure
      note={props.value.trim() ? undefined : "仅限邀请"}
      maxLength={64}
      placeholder="XXXX-XXXX-XXXX-XXXX"
    />
  );
}

function NewPasswordFields({ state }: { state: ReturnType<typeof useRegisterState> }) {
  const { draft, updateField, submitting } = state;
  return (
    <>
      <PasswordField
        label="设置密码"
        voice={4}
        value={draft.password}
        onChange={(v) => updateField("password", v)}
        autoComplete="new-password"
        placeholder={PASSWORD_RULE_HINT}
        disabled={submitting}
        showStrength
      />
      <PasswordField
        label="确认密码"
        voice={5}
        value={draft.confirmPassword}
        onChange={(v) => updateField("confirmPassword", v)}
        autoComplete="new-password"
        placeholder="再次输入密码"
        disabled={submitting}
        matchTarget={draft.password}
      />
    </>
  );
}

export function RegisterForm(props: RegisterFormProps) {
  const { phoneDigits, onPhoneChange, inviteRequired, inviteCode } = props;
  const state = useRegisterState(phoneDigits, inviteRequired ? inviteCode : null, props.nextPath);
  const { draft, updateField, submitting, serverError, clearError, onSubmit } = state;
  return (
    <form
      aria-describedby={serverError ? HINT_ID : undefined}
      onChange={clearError}
      onSubmit={onSubmit}
      noValidate
    >
      <AuthFieldGroup>
        {inviteRequired ? (
          <InviteField
            value={inviteCode}
            onChange={props.onInviteCodeChange}
            invalid={state.inviteError}
            disabled={submitting}
          />
        ) : null}
        <PhoneField
          value={phoneDigits}
          onChange={onPhoneChange}
          serverErrorId={state.phoneError ? HINT_ID : undefined}
          onReset={clearError}
          disabled={submitting}
        />
        <TextField
          label="研究员称呼"
          voice={3}
          note="选填"
          value={draft.displayName}
          onChange={(v) => updateField("displayName", v)}
          disabled={submitting}
          maxLength={24}
          placeholder="留空自动命名"
        />
        <NewPasswordFields state={state} />
      </AuthFieldGroup>
      <AuthSubmit
        id={HINT_ID}
        label="创建独立空间"
        hint={state.hint}
        serverError={serverError}
        submitting={submitting}
        canSubmit={state.canSubmit}
      />
    </form>
  );
}
