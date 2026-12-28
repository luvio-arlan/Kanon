"use client";

import {
  evaluatePasswordStrength,
  PASSWORD_MAX_LENGTH,
  type PasswordStrengthResult,
} from "@kanon/core";
import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { type KeyboardEvent, type PointerEvent, useId, useState } from "react";
import {
  AUTH_ICON_BUTTON_CLASS,
  AUTH_INPUT_CLASS,
  AuthConfirmedMark,
  AuthField,
  AuthFieldNote,
  type AuthVoice,
} from "./auth-field";
import { FieldError } from "./field-error";

export interface PasswordFieldProps {
  label: string;
  value: string;
  voice: AuthVoice;
  onChange: (next: string) => void;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
  disabled?: boolean;
  showStrength?: boolean;
  matchTarget?: string;
}

const STRENGTH_TONES: Record<PasswordStrengthResult["level"], string> = {
  empty: "bg-hairline",
  weak: "bg-status-fail",
  fair: "bg-status-warn",
  good: "bg-status-pass",
  strong: "bg-status-pass",
};

function StrengthNote({ strength }: { strength: PasswordStrengthResult }) {
  const missing = strength.rules.find((rule) => rule.required && !rule.passed);
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <AuthFieldNote>{missing ? `需满足：${missing.label}` : "密码强度已达标"}</AuthFieldNote>
      <span className="grid w-16 shrink-0 grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1 rounded-pill transition-colors duration-300 motion-reduce:transition-none ${
              strength.score >= step ? STRENGTH_TONES[strength.level] : "bg-titanium"
            }`}
          />
        ))}
      </span>
    </span>
  );
}

function PasswordNote(props: {
  id: string;
  error: string | null;
  capsLock: boolean;
  strength: PasswordStrengthResult | null;
}) {
  if (props.error) return <FieldError id={props.id} message={props.error} />;
  if (props.capsLock) {
    return <span className="shrink-0 text-xs text-status-warn">大写锁定已开启</span>;
  }
  return props.strength ? <StrengthNote strength={props.strength} /> : null;
}

function VisibilityToggle(p: { visible: boolean; onToggle: () => void }) {
  const Icon = p.visible ? IconEyeOff : IconEye;
  return (
    <button
      type="button"
      onClick={p.onToggle}
      aria-label={p.visible ? "隐藏密码" : "显示密码"}
      className={AUTH_ICON_BUTTON_CLASS}
    >
      <Icon size={16} stroke={1.5} />
    </button>
  );
}

export function PasswordField(props: PasswordFieldProps) {
  const inputId = useId();
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [touched, setTouched] = useState(false);
  const { matched, error } = confirmation(props, touched);
  const strength = props.showStrength && props.value ? evaluatePasswordStrength(props.value) : null;
  const readCapsLock = (e: KeyboardEvent<HTMLInputElement> | PointerEvent<HTMLInputElement>) =>
    setCapsLock(e.getModifierState("CapsLock"));

  return (
    <AuthField
      id={inputId}
      label={props.label}
      voice={props.voice}
      invalid={Boolean(error)}
      note={<PasswordNote id={inputId} error={error} capsLock={capsLock} strength={strength} />}
    >
      <input
        id={inputId}
        type={visible ? "text" : "password"}
        autoComplete={props.autoComplete}
        disabled={props.disabled}
        maxLength={PASSWORD_MAX_LENGTH}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value.slice(0, PASSWORD_MAX_LENGTH))}
        onPointerDown={readCapsLock}
        onKeyUp={readCapsLock}
        onKeyDown={readCapsLock}
        onBlur={() => {
          setTouched(true);
          setCapsLock(false);
        }}
        placeholder={props.placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={AUTH_INPUT_CLASS}
      />
      <VisibilityToggle visible={visible} onToggle={() => setVisible(!visible)} />
      <AuthConfirmedMark show={matched} />
    </AuthField>
  );
}

function confirmation(props: PasswordFieldProps, touched: boolean) {
  if (props.matchTarget === undefined) return { matched: false, error: null };
  if (!props.value) return { matched: false, error: touched ? "请再次确认密码" : null };
  const matched = props.value === props.matchTarget;
  return { matched, error: matched ? null : "两次输入的密码不一致" };
}
