/**
 * Closes the search the same way Alt+F toggle-off does: the overlay content
 * script plays the exit voice and asks the frame to animate out. The toolbar
 * popup just closes.
 */
export const HIDE_OMNIBAR_MESSAGE = "chrome-deck:hide-omnibar";

export function isHideOmnibarMessage(raw: unknown): boolean {
  return (raw as { type?: string } | null)?.type === HIDE_OMNIBAR_MESSAGE;
}

export async function hideOmnibarFromSender(
  sender: { tab?: { id?: number } },
  {
    sendToTab = (tabId: number) =>
      browser.tabs.sendMessage(tabId, { type: HIDE_OMNIBAR_MESSAGE }),
    sendToExtension = () => browser.runtime.sendMessage({ type: HIDE_OMNIBAR_MESSAGE }),
  }: {
    sendToTab?: (tabId: number) => Promise<unknown>;
    sendToExtension?: () => Promise<unknown>;
  } = {},
): Promise<void> {
  const tabId = sender.tab?.id;
  if (tabId != null) {
    await sendToTab(tabId).catch(() => undefined);
    return;
  }
  await sendToExtension().catch(() => undefined);
}
