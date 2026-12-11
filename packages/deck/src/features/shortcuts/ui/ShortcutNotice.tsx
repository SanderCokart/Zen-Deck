import { useEffect, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { cn } from "@browser-deck/ui/cn";
import { primaryButtonClass } from "../../search/ui/lib/styles";
import {
  CHROME_SHORTCUTS_URL,
  missingShortcuts,
  type RequiredShortcut,
} from "../model/missing-shortcuts";

/** Re-reads the bindings whenever the page comes back into view. */
function useMissingShortcuts(required: readonly RequiredShortcut[]): RequiredShortcut[] {
  const [missing, setMissing] = useState<RequiredShortcut[]>([]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (!browser.commands?.getAll) return;
      void browser.commands
        .getAll()
        .then((commands) => {
          if (alive) setMissing(missingShortcuts(required, commands));
        })
        .catch((error: unknown) => debugError("Could not read shortcuts:", error));
    };
    refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [required]);

  return missing;
}

/**
 * A bar above the search while a required shortcut is unbound. Chrome will
 * not set these keys itself, so the button opens its shortcuts page.
 */
export function ShortcutNotice({ required }: { required: readonly RequiredShortcut[] }) {
  const missing = useMissingShortcuts(required);
  if (missing.length === 0) return null;

  return (
    <div
      role="status"
      class={cn(
        "border-zen-line mb-[var(--zen-space-4)] flex shrink-0 flex-wrap items-center justify-between",
        "gap-[var(--zen-space-3)] rounded-[var(--zen-radius)] border px-[var(--zen-space-3)] py-[var(--zen-space-2)]",
        "text-zen-subtle text-[length:var(--zen-text-sm)]",
      )}
      data-testid="zen-shortcut-notice"
    >
      <span class="min-w-0">
        <span class="text-zen-danger font-semibold">Shortcuts not set. </span>
        {missing.map((shortcut, index) => (
          <span key={shortcut.name}>
            {index > 0 ? "; " : ""}
            <kbd class="font-mono">{shortcut.key}</kbd> {shortcut.purpose}
          </span>
        ))}
        . Chrome does not set these itself.
      </span>
      <button
        type="button"
        class={cn(
          primaryButtonClass,
          "px-[var(--zen-space-3)] py-[var(--zen-space-1)] text-[length:var(--zen-text-sm)]",
        )}
        data-testid="zen-shortcut-notice-open"
        onClick={() => {
          void browser.tabs
            .create({ url: CHROME_SHORTCUTS_URL })
            .catch((error: unknown) => debugError("Could not open shortcuts:", error));
        }}
      >
        Set shortcuts
      </button>
    </div>
  );
}
