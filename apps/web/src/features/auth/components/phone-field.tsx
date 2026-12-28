"use client";

import {
  extractChinaMobileDigits,
  formatChinaPhoneDisplay,
  normalizeChinaPhone,
} from "@kanon/core";
import { IconX } from "@tabler/icons-react";
import { useId, useState } from "react";
import {
  AUTH_ICON_BUTTON_CLASS,
  AUTH_INPUT_CLASS,
  AuthConfirmedMark,
  AuthField,
} from "./auth-field";
import { FieldError } from "./field-error";

export interface PhoneFieldProps {
  value: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  serverErrorId?: string;
  onReset?: () => void;
}

function resolvePhoneError(digits: string, touched: boolean) {
  if (!touched || digits.length === 0) return null;
  if (normalizeChinaPhone(digits) !== null) return null;
  if (digits.length >= 2 && !/^1[3-9]/.test(digits)) {
    return "中国大陆手机号应以 13–19 开头";
  }
  return `还差 ${Math.max(1, 11 - digits.length)} 位数字`;
}

export function PhoneField(props: PhoneFieldProps) {
  const { value, onChange, disabled = false, onReset } = props;
  const inputId = useId();
  const [touched, setTouched] = useState(false);
  const digits = extractChinaMobileDigits(value);
  const error = resolvePhoneError(digits, touched);
  const invalid = Boolean(error || props.serverErrorId);

  return (
    <AuthField
      id={inputId}
      label="手机号"
      voice={2}
      invalid={invalid}
      note={<FieldError id={inputId} message={error} />}
    >
      <span className="shrink-0 border-r border-hairline pr-2.5 font-figure text-base leading-5 text-ink-secondary tabular-nums select-none">
        +86
      </span>
      <input
        id={inputId}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        disabled={disabled}
        value={formatChinaPhoneDisplay(digits)}
        onChange={(e) => onChange(extractChinaMobileDigits(e.target.value))}
        onBlur={() => setTouched(true)}
        placeholder="138 0013 8000"
        aria-invalid={invalid}
        aria-describedby={error ? `${inputId}-error` : props.serverErrorId}
        className={`${AUTH_INPUT_CLASS} font-figure tabular-nums`}
      />
      {digits.length > 0 && !disabled ? (
        <button
          type="button"
          onClick={() => resetPhone(inputId, onChange, onReset)}
          aria-label="清空手机号"
          className={AUTH_ICON_BUTTON_CLASS}
        >
          <IconX size={14} stroke={1.5} />
        </button>
      ) : null}
      <AuthConfirmedMark show={normalizeChinaPhone(digits) !== null} />
    </AuthField>
  );
}

function resetPhone(id: string, change: (value: string) => void, reset?: () => void) {
  reset?.();
  change("");
  document.getElementById(id)?.focus();
}
