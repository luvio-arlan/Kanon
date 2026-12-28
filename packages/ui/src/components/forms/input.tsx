import type { InputHTMLAttributes, Ref } from "react";
import { cn } from "../../lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  variant?: "default" | "editorial";
  leading?: string;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ leading, ...props }: InputProps) {
  if (!leading) return <BareInput {...props} />;
  return (
    <span className="relative block w-full">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-figure text-sm text-ink-muted tabular-nums"
      >
        {leading}
      </span>
      <BareInput
        {...props}
        style={{ paddingLeft: `calc(${leading.trim().length}ch + 1.25rem)`, ...props.style }}
      />
    </span>
  );
}

function BareInput({
  className,
  type = "text",
  variant = "default",
  ...props
}: Omit<InputProps, "leading">) {
  return (
    <input
      type={type}
      className={cn(
        variant === "editorial"
          ? [
              "flex w-full border-0 bg-transparent p-0 text-sm text-ink-primary shadow-none",
              "placeholder:text-ink-muted/65 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            ]
          : [
              "flex h-10 w-full rounded-control border border-hairline bg-canvas/55 px-3.5 py-2 text-sm text-ink-primary shadow-input",
              "placeholder:text-ink-muted/85 transition-[border-color,box-shadow,background-color] duration-150 ease-[var(--ease-kanon)] motion-reduce:transition-none",
              "hover:border-strong hover:bg-canvas/80 focus-visible:border-accent-coral focus-visible:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-coral-soft",
              "aria-[invalid=true]:border-status-fail aria-[invalid=true]:focus-visible:border-status-fail aria-[invalid=true]:focus-visible:ring-status-fail-soft",
              "disabled:cursor-not-allowed disabled:opacity-50",
            ],
        className,
      )}
      {...props}
    />
  );
}
