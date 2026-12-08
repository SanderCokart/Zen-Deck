/**
 * Empties storage.local, then reloads. Chrome has no profile backup file.
 */
export async function wipeExtensionData({
  clearStorage = () => browser.storage.local.clear(),
  reload = () => browser.runtime.reload(),
}: {
  clearStorage?: () => Promise<void>;
  reload?: () => void;
} = {}): Promise<void> {
  await clearStorage();
  reload();
}
