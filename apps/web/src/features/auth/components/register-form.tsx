"use client";

import { PASSWORD_RULE_HINT } from "@kanon/core";
import { IconArrowRight, IconLoader2 } from "@tabler/icons-react";
import { useId } from "react";
import { useRegisterState } from "../lib/use-register-state";
import { PasswordField } from "./password-field";
import { PhoneField } from "./phone-field";

export interface RegisterFormProps {
  phoneDigits: string;
  onPhoneChange: (next: string) => void;
  inviteRequired: boolean;
  inviteCode: string;
  nextPath?: string;
  onInviteCodeChange: (next: string) => void;
  onSwitchToLogin: () => void;
}

function LineField(props: {
  label: string;
  hint?: string;
  invalid?: boolean;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  maxLength: number;
  placeholder: string;
  autoComplete?: string;
}) {
  const fieldId = useId();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={fieldId} className="text-xs tracking-wide text-ink-secondary">
          {props.label}
        </label>
        {props.hint ? <span className="text-xs text-ink-muted">{props.hint}</span> : null}
      </div>
      <div className="group relative flex h-12 items-center border-b border-strong transition-colors duration-200 hover:border-ink-primary/40">
        <input
          id={fieldId}
          aria-invalid={props.invalid}
          aria-describedby={props.invalid ? "register-hint" : undefined}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          maxLength={props.maxLength}
          disabled={props.disabled}
          placeholder={props.placeholder}
          autoComplete={props.autoComplete}
          spellCheck={false}
          className="kanon-input-canvas h-full w-full min-w-0 bg-transparent text-base text-ink-primary placeholder:text-sm placeholder:text-ink-muted/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] origin-left scale-x-0 bg-accent-coral transition-transform duration-300 ease-[var(--ease-kanon)] motion-reduce:transition-none group-focus-within:scale-x-100"
        />
      </div>
    </div>
  );
}

function RegisterSubmitFooter(props: {
  serverError: string | null;
  submitting: boolean;
  canSubmit: boolean;
  hint: string | null;
  onSwitchToLogin: () => void;
}) {
  return (
    <div className="space-y-5 pt-1">
      {props.hint && !props.serverError ? (
        <p id="register-hint" className="text-xs text-ink-secondary">
          {props.hint}
        </p>
      ) : null}
      {props.serverError ? (
        <p id="register-hint" role="alert" className="text-xs text-status-fail">
          {props.serverError}
        </p>
      ) : null}
      <button
        type="submit"
        aria-describedby={props.serverError || props.hint ? "register-hint" : undefined}
        disabled={!props.canSubmit}
        className="kanon-cta-sheen group inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink-primary px-6 text-sm font-medium text-ink-inverse shadow-button-primary transition-[filter,opacity,background-color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none hover:brightness-[1.08] active:brightness-95 disabled:cursor-not-allowed disabled:opacity-35"
      >
        {props.submitting ? <IconLoader2 size={15} stroke={1.5} className="animate-spin" /> : null}
        <span>创建独立空间</span>
        {!props.submitting ? (
          <IconArrowRight
            size={15}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none group-hover:translate-x-0.5"
          />
        ) : null}
      </button>
      <div className="flex items-center justify-center text-xs">
        <button
          type="button"
          onClick={props.onSwitchToLogin}
          className="cursor-pointer text-ink-muted transition-colors duration-150 ease-[var(--ease-kanon)] hover:text-ink-primary"
        >
          已有账号？直接登录
        </button>
      </div>
    </div>
  );
}

function PasswordPairFields(props: {
  password: string;
  confirmPassword: string;
  onChange: (key: "password" | "confirmPassword", next: string) => void;
  disabled: boolean;
}) {
  return (
    <>
      <PasswordField
        label="设置密码"
        value={props.password}
        onChange={(v) => props.onChange("password", v)}
        autoComplete="new-password"
        placeholder={PASSWORD_RULE_HINT}
        disabled={props.disabled}
        showStrength
      />
      <PasswordField
        label="确认密码"
        value={props.confirmPassword}
        onChange={(v) => props.onChange("confirmPassword", v)}
        autoComplete="new-password"
        placeholder="再次输入密码"
        disabled={props.disabled}
        matchTarget={props.password}
      />
    </>
  );
}

function InviteCodeField(props: {
  invalid: boolean;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
}) {
  return (
    <LineField
      label="邀请码"
      invalid={props.invalid}
      hint={props.value.trim() ? undefined : "仅限邀请"}
      value={props.value}
      onChange={props.onChange}
      disabled={props.disabled}
      maxLength={64}
      placeholder="XXXX-XXXX-XXXX-XXXX"
      autoComplete="off"
    />
  );
}

export function RegisterForm(props: RegisterFormProps) {
  const { phoneDigits, onPhoneChange, inviteRequired, inviteCode } = props;
  const state = useRegisterState(phoneDigits, inviteRequired ? inviteCode : null, props.nextPath);
  const { draft, updateField, submitting, serverError, clearError, onSubmit } = state;
  return (
    <>
      <h1 className="text-3xl font-normal tracking-tight text-ink-primary">开通独立投研空间</h1>
      <form
        aria-describedby={serverError ? "register-hint" : undefined}
        onChange={clearError}
        onSubmit={onSubmit}
        className="space-y-6"
        noValidate
      >
        {inviteRequired ? (
          <InviteCodeField
            invalid={state.inviteError}
            value={inviteCode}
            onChange={props.onInviteCodeChange}
            disabled={submitting}
          />
        ) : null}
        <PhoneField
          value={phoneDigits}
          onChange={onPhoneChange}
          serverErrorId={state.phoneError ? "register-hint" : undefined}
          onReset={clearError}
          disabled={submitting}
        />
        <DisplayNameField
          name={draft.displayName}
          disabled={submitting}
          onChange={(v) => updateField("displayName", v)}
        />
        <PasswordPairFields
          password={draft.password}
          confirmPassword={draft.confirmPassword}
          onChange={updateField}
          disabled={submitting}
        />
        <RegisterSubmitFooter {...state} onSwitchToLogin={props.onSwitchToLogin} />
      </form>
    </>
  );
}
function DisplayNameField(p: { name: string; disabled: boolean; onChange: (v: string) => void }) {
  return (
    <LineField
      label="研究员称呼"
      hint="选填"
      value={p.name}
      onChange={p.onChange}
      disabled={p.disabled}
      maxLength={24}
      placeholder="留空自动命名"
    />
  );
}
