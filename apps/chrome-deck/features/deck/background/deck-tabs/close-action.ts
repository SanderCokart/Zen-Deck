/**
 * What Ctrl+W / overlay Close does to a tab. Chrome-native Zen pins keep
 * their stored URL; Deck pins use the frozen Deck row URL. Neither is removed.
 */
export type PinCloseAction =
  | { kind: "close" }
  | { kind: "restore"; url: string }
  | { kind: "unload" };

export function pinCloseAction(input: {
  liveUrl?: string;
  chromePinned: boolean;
  zenPinnedUrl?: string;
  deckPinned: boolean;
  deckUrl?: string;
}): PinCloseAction {
  const live = input.liveUrl ?? "";
  if (input.zenPinnedUrl && live !== input.zenPinnedUrl) {
    return { kind: "restore", url: input.zenPinnedUrl };
  }
  if (input.zenPinnedUrl || input.chromePinned) {
    return { kind: "unload" };
  }
  if (input.deckPinned && input.deckUrl && live !== input.deckUrl) {
    return { kind: "restore", url: input.deckUrl };
  }
  if (input.deckPinned) {
    return { kind: "unload" };
  }
  return { kind: "close" };
}
