export function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <span id={`${id}-error`} role="alert" className="min-w-0 truncate text-xs text-status-fail">
      {message}
    </span>
  ) : null;
}
