export function ignoreKey(event: KeyboardEvent) {
  return event.repeat || event.isComposing || event.defaultPrevented;
}
export function ignorePlainShortcut(event: KeyboardEvent) {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input,textarea,select"))
  )
    return true;
  return event.metaKey || event.ctrlKey || event.altKey;
}
export function matchesCommand(event: KeyboardEvent, key: string) {
  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === key;
}

export function overlayVisible() {
  return Boolean(
    document.querySelector(
      '[role="dialog"]:not([aria-hidden="true"]),[role="menu"],[role="listbox"],[data-slot="popover"]',
    ),
  );
}
