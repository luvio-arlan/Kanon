import { IconArrowRight, IconLoader2 } from "@tabler/icons-react";

export interface AuthSubmitProps {
  id: string;
  label: string;
  hint: string | null;
  serverError: string | null;
  submitting: boolean;
  canSubmit: boolean;
}

export function AuthSubmit(props: AuthSubmitProps) {
  const message = props.serverError ?? props.hint;
  return (
    <div>
      <div className="flex min-h-11 items-center">
        {message ? (
          <p
            id={props.id}
            role={props.serverError ? "alert" : undefined}
            className={`text-xs ${props.serverError ? "text-status-fail" : "text-ink-muted"}`}
          >
            {message}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        aria-describedby={message ? props.id : undefined}
        disabled={!props.canSubmit}
        className="kanon-cta-sheen group inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-pill bg-ink-primary px-6 text-sm font-medium text-ink-inverse shadow-button-primary transition-[filter,background-color,color,box-shadow] duration-300 ease-[var(--ease-kanon)] hover:brightness-[1.08] active:brightness-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-muted disabled:shadow-none motion-reduce:transition-none"
      >
        {props.submitting ? <IconLoader2 size={15} stroke={1.5} className="animate-spin" /> : null}
        <span>{props.label}</span>
        {props.submitting ? null : (
          <IconArrowRight
            size={15}
            stroke={1.5}
            className="transition-transform duration-150 ease-[var(--ease-kanon)] group-enabled:group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        )}
      </button>
    </div>
  );
}
