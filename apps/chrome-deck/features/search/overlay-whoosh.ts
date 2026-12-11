import { openTransitionVoice } from "@browser-deck/deck/features/search/ui/lib/open-motion";
import { readDisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import {
  isOverlayWhooshReadyMessage,
  overlayWhooshPlayMessage,
  OVERLAY_WHOOSH_PING_TYPE,
  type OverlayWhooshPlayMessage,
} from "./overlay-transition-sound";

const OFFSCREEN_PATH = "offscreen.html";
const OVERLAY_HOST_ID = "chrome-deck-overlay";

type OffscreenApi = {
  hasDocument: () => Promise<boolean>;
  createDocument: (options: {
    url: string;
    reasons: string[];
    justification: string;
  }) => Promise<void>;
};

function offscreenApi(): OffscreenApi | undefined {
  const root = globalThis as {
    chrome?: { offscreen?: OffscreenApi };
    browser?: { offscreen?: OffscreenApi };
  };
  return root.chrome?.offscreen ?? root.browser?.offscreen;
}

function extensionUrl(path: string): string {
  try {
    return (browser.runtime.getURL as (resource: string) => string)(path);
  } catch {
    return path;
  }
}

export async function ensureOverlayWhooshDocument(
  offscreen: OffscreenApi | undefined = offscreenApi(),
  getUrl: (path: string) => string = extensionUrl,
): Promise<boolean> {
  if (!offscreen) return false;
  if (await offscreen.hasDocument()) return true;
  try {
    await offscreen.createDocument({
      url: getUrl(OFFSCREEN_PATH),
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play overlay open and close sounds",
    });
    return true;
  } catch {
    return offscreen.hasDocument();
  }
}

export async function overlayWhooshPlayPayload(
  phase: "in" | "out",
  read = readDisplaySettings,
): Promise<OverlayWhooshPlayMessage | undefined> {
  const settings = await read();
  if (!settings.soundEnabled) return undefined;
  return overlayWhooshPlayMessage(
    openTransitionVoice(settings.openTransition, settings.openTransitionMs, phase),
    settings.soundVolume,
  );
}

export async function playOverlayWhoosh(
  phase: "in" | "out",
  {
    offscreen = offscreenApi(),
    send = (message: unknown) => browser.runtime.sendMessage(message),
    waitUntilReady,
    payload = overlayWhooshPlayPayload,
  }: {
    offscreen?: OffscreenApi | undefined;
    send?: (message: unknown) => Promise<unknown>;
    waitUntilReady?: () => Promise<void>;
    payload?: (phase: "in" | "out") => Promise<OverlayWhooshPlayMessage | undefined>;
  } = {},
): Promise<void> {
  const message = await payload(phase);
  if (!message) return;
  const existed = offscreen ? await offscreen.hasDocument() : false;
  const waiting = !existed && waitUntilReady ? waitUntilReady() : undefined;
  if (!(await ensureOverlayWhooshDocument(offscreen))) return;
  if (!existed) await send({ type: OVERLAY_WHOOSH_PING_TYPE }).catch(() => undefined);
  await waiting;
  await send(message).catch(() => undefined);
}

function waitForOverlayWhooshReady(): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timeout);
      browser.runtime.onMessage.removeListener(onMessage);
      resolve();
    };
    const onMessage = (raw: unknown) => {
      if (isOverlayWhooshReadyMessage(raw)) finish();
    };
    const timeout = setTimeout(finish, 2000);
    browser.runtime.onMessage.addListener(onMessage);
  });
}

/** True when Alt+F's overlay host is already in the tab. */
export async function overlayHostIsOpen(
  tabId: number,
  execute: (details: {
    target: { tabId: number };
    func: () => boolean;
  }) => Promise<Array<{ result?: boolean } | undefined>> = (details) =>
    browser.scripting.executeScript(details),
): Promise<boolean> {
  try {
    const hits = await execute({
      target: { tabId },
      func: () => Boolean(document.getElementById(OVERLAY_HOST_ID)),
    });
    return Boolean(hits[0]?.result);
  } catch {
    return false;
  }
}

/** Open the offscreen speaker at worker start; Alt+F plays there, not in the tab. */
export function registerOverlayWhoosh(): void {
  void ensureOverlayWhooshDocument();
}

export function playOverlayWhooshFromCommand(phase: "in" | "out"): void {
  void playOverlayWhoosh(phase, { waitUntilReady: waitForOverlayWhooshReady });
}
