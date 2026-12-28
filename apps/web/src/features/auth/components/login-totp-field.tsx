"use client";
import { KANON_TRANSITION_FAST, useOpenFocus } from "@kanon/ui";
import { motion } from "framer-motion";
import { useState } from "react";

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
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      transition={KANON_TRANSITION_FAST}
      className="overflow-hidden"
    >
      <div className="space-y-2 pt-1">
        <label htmlFor="login-totp" className="block text-xs tracking-wide text-ink-secondary">
          {recovery ? "恢复码" : "两步验证码"}
        </label>
        <div className="group relative flex h-12 items-center border-b border-strong transition-colors duration-200 hover:border-ink-primary/40">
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
            className="kanon-input-canvas h-full w-full min-w-0 bg-transparent font-figure text-base tracking-[0.18em] text-ink-primary tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-ink-muted/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] origin-left scale-x-0 bg-accent-coral transition-transform duration-300 ease-[var(--ease-kanon)] motion-reduce:transition-none group-focus-within:scale-x-100"
          />
        </div>
        <RecoveryToggle
          recovery={recovery}
          disabled={p.disabled}
          onSwitch={() => {
            setRecovery(!recovery);
            p.onReset();
            p.onChange("");
            inputRef.current?.focus();
          }}
        />
      </div>
    </motion.div>
  );
}
function RecoveryToggle(p: { recovery: boolean; disabled: boolean; onSwitch: () => void }) {
  return (
    <button
      type="button"
      disabled={p.disabled}
      className="text-xs text-ink-secondary"
      onClick={p.onSwitch}
    >
      {p.recovery ? "使用验证码" : "使用恢复码"}
    </button>
  );
}
