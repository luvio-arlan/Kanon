export function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={`${id}-error`} className="text-xs text-status-fail">
      {message}
    </p>
  ) : null;
}
