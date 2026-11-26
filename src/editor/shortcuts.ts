export function historyShortcut(event: KeyboardEvent): "undo" | "redo" | undefined {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey === event.metaKey) return;
  if (event.target instanceof HTMLElement && (event.target.isContentEditable
    || event.target.closest('textarea, input:not([type]), input[type="text"], input[type="number"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"]'))) return;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && event.ctrlKey && !event.shiftKey) return "redo";
}
