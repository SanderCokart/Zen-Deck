/**
 * What Ctrl+W / overlay Close does to a tab. Chrome-native Zen pins keep
 * their stored URL. Ordinary tabs close.
 */
export type PinCloseAction =
  | { kind: "close" }
  | { kind: "restore"; url: string }
  | { kind: "unload" };

export function pinCloseAction(input: {
  liveUrl?: string;
  chromePinned: boolean;
  zenPinnedUrl?: string;
}): PinCloseAction {
  const live = input.liveUrl ?? "";
  if (input.zenPinnedUrl && live !== input.zenPinnedUrl) {
    return { kind: "restore", url: input.zenPinnedUrl };
  }
  if (input.zenPinnedUrl || input.chromePinned) {
    return { kind: "unload" };
  }
  return { kind: "close" };
}

type CloseTarget = {
  id?: number;
  lastAccessed?: number;
  index: number;
  discarded?: boolean;
  pinned?: boolean;
  newTab?: boolean;
};

function byRecency(a: CloseTarget, b: CloseTarget) {
  const byAccess = (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
  if (byAccess !== 0) return byAccess;
  return a.index - b.index;
}

/**
 * Where to land after Ctrl+W. Prefer a loaded page, then a sleeping unpinned
 * tab, then an existing New Tab. Never invent a second NTP while one remains,
 * and never wake an unloaded pin.
 */
export function pickTabToActivateAfterClose(
  others: CloseTarget[],
  opts: { allowDiscarded?: boolean } = {},
): number | undefined {
  const real = others.filter((tab) => tab.id != null && tab.newTab !== true);
  const live = real.filter((tab) => tab.discarded !== true);
  const sleeping = real.filter((tab) => tab.discarded === true && tab.pinned !== true);
  const pool = live.length > 0 ? live : opts.allowDiscarded === true ? sleeping : [];
  if (pool.length > 0) return [...pool].sort(byRecency)[0]?.id;
  const ntp = others.filter((tab) => tab.id != null && tab.newTab === true);
  return ntp.length > 0 ? [...ntp].sort(byRecency)[0]?.id : undefined;
}
