"use client";
import { useOpenFocus } from "@kanon/ui";
import { useState } from "react";
import { AUTH_INPUT_CLASS, AuthField } from "./auth-field";

interface TotpProps {
  onReset: () => void;
  error: string | null;
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}

export function LoginTotpField(p: TotpProps) {
  const inputRef = useOpenFocus<HTMLInputElement>(!p.disabled);
  const [recovery, setRecovery] = useState(false);
  const switchKind = () => {
    setRecovery(!recovery);
    p.onReset();
    p.onChange("");
    inputRef.current?.focus();
  };
  return (
    <AuthField
      id="login-totp"
      label={recovery ? "恢复码" : "两步验证码"}
      voice={5}
      invalid={Boolean(p.error)}
      note={
        <button
          type="button"
          disabled={p.disabled}
          onClick={switchKind}
          className="relative z-10 shrink-0 cursor-pointer text-xs text-ink-secondary transition-colors duration-150 hover:text-ink-primary"
        >
          {recovery ? "使用验证码" : "使用恢复码"}
        </button>
      }
    >
      <input
        id="login-totp"
        type="text"
        ref={inputRef}
        inputMode={recovery ? "text" : "numeric"}
        aria-invalid={Boolean(p.error)}
        aria-describedby={p.error ? "login-hint" : undefined}
        autoComplete="one-time-code"
        maxLength={16}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value.slice(0, 16))}
        placeholder={recovery ? "输入恢复码" : "输入 6 位动态验证码"}
        disabled={p.disabled}
        className={`${AUTH_INPUT_CLASS} font-figure tracking-[0.18em] tabular-nums placeholder:font-sans placeholder:tracking-normal`}
      />
    </AuthField>
  );
}
