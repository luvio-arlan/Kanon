import { IconCheck } from "@tabler/icons-react";
import type { ReactNode } from "react";

export const AUTH_INPUT_CLASS =
  "relative z-10 h-8 w-full min-w-0 bg-transparent text-base text-ink-primary placeholder:text-sm placeholder:text-ink-muted/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export const AUTH_ICON_BUTTON_CLASS =
  "relative z-10 -mr-1.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-pill text-ink-muted transition-[background-color,color] duration-150 ease-[var(--ease-kanon)] hover:bg-muted hover:text-ink-primary";

export type AuthVoice = 1 | 2 | 3 | 4 | 5;

export interface AuthFieldProps {
  id: string;
  label: string;
  voice: AuthVoice;
  invalid?: boolean;
  note?: ReactNode;
  children: ReactNode;
}

export function AuthFieldGroup({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-hairline overflow-hidden rounded-panel border border-strong bg-surface shadow-input">
      {children}
    </div>
  );
}

export function AuthField({ id, label, voice, invalid, note, children }: AuthFieldProps) {
  return (
    <div
      data-voice={voice}
      className={`group relative px-4 pt-2 pb-1.5 transition-colors duration-200 motion-reduce:transition-none ${
        invalid ? "bg-status-fail-soft" : "hover:bg-muted/45 focus-within:bg-surface"
      }`}
    >
      <div className="flex h-5 items-center justify-between gap-3">
        <label
          htmlFor={id}
          className="shrink-0 text-xs text-ink-muted transition-colors duration-200 after:absolute after:inset-0 after:cursor-text group-focus-within:text-ink-primary"
        >
          {label}
        </label>
        {note}
      </div>
      <div className="flex items-center gap-2">{children}</div>
      <span
        aria-hidden="true"
        style={{ backgroundColor: invalid ? "var(--status-fail)" : `var(--voice-${voice})` }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 ease-[var(--ease-kanon)] group-focus-within:scale-x-100 motion-reduce:transition-none"
      />
    </div>
  );
}

export function AuthFieldNote({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} className="min-w-0 truncate text-xs text-ink-muted">
      {children}
    </span>
  );
}

export function AuthConfirmedMark({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <IconCheck size={16} stroke={1.5} aria-hidden="true" className="shrink-0 text-status-pass" />
  );
}
