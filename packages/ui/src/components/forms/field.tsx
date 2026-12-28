"use client";

import { type ReactNode, useId } from "react";
import { cn } from "../../lib/cn";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

export interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  trailing?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

export function Field({ label, hint, error, trailing, className, children }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex min-h-4 items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-ink-secondary">
          {label}
        </label>
        {trailing}
      </div>
      {children({
        id,
        "aria-describedby": note ? noteId : undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {note ? (
        <p
          id={noteId}
          role={error ? "alert" : undefined}
          className={cn(
            "mt-1.5 text-xs leading-relaxed",
            error ? "text-status-fail" : "text-ink-muted",
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}
