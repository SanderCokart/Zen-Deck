/**
 * Chrome will not set some suggested keys (Alt+F is Chrome's menu on Windows,
 * Ctrl+W cannot be suggested at all), so the user binds them by hand at
 * `chrome://extensions/shortcuts`. This finds the ones still unbound.
 */

/** A command the app needs bound, and the key we tell the user to use. */
export interface RequiredShortcut {
  /** The manifest command name. */
  name: string;
  /** The key to suggest, as the user types it on the shortcuts page. */
  key: string;
  /** What breaks while it is unbound, in a few words. */
  purpose: string;
}

/** The fields of `commands.Command` this reads. */
export interface CommandBinding {
  name?: string;
  shortcut?: string;
}

/** Required shortcuts with no key, in the order given. */
export function missingShortcuts(
  required: readonly RequiredShortcut[],
  commands: readonly CommandBinding[],
): RequiredShortcut[] {
  const bound = new Set(
    commands
      .filter((command) => command.name != null && (command.shortcut ?? "").trim() !== "")
      .map((command) => command.name),
  );
  return required.filter((shortcut) => !bound.has(shortcut.name));
}

export const CHROME_SHORTCUTS_URL = "chrome://extensions/shortcuts";
