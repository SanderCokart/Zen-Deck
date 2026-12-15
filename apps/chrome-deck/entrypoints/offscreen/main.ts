/**
 * Always-on speaker for overlay open/close. The service worker has no DOM, so
 * it cannot play audio; this hidden document can. Chrome only exposes
 * runtime messaging here (not storage), so the worker sends the voice and
 * volume. AUDIO_PLAYBACK unlocks HTMLAudioElement, not a live AudioContext.
 */
import { playVoiceAsHtmlAudio } from "@browser-deck/ui/sound/engine";
import {
  isOverlayWhooshPingMessage,
  isOverlayWhooshPlayMessage,
  OVERLAY_WHOOSH_READY_TYPE,
} from "@/features/search/overlay-transition-sound";
import { initChromeBridgeClient } from "@/features/bridge/offscreen/bridge-client";

function signalReady(): void {
  void browser.runtime.sendMessage({ type: OVERLAY_WHOOSH_READY_TYPE }).catch(() => undefined);
}

browser.runtime.onMessage.addListener((raw: unknown) => {
  if (isOverlayWhooshPingMessage(raw)) {
    signalReady();
    return;
  }
  if (!isOverlayWhooshPlayMessage(raw)) return;
  void playVoiceAsHtmlAudio(raw.voice, raw.volume);
});

signalReady();

// The chrome-mcp bridge socket lives here too (the worker cannot hold one).
initChromeBridgeClient();
