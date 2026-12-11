import { SOUND_VOICES, type SoundVoice } from "@browser-deck/ui/sound/engine";

export const OVERLAY_WHOOSH_PLAY_TYPE = "chrome-deck:overlay-whoosh-play";
export const OVERLAY_WHOOSH_READY_TYPE = "chrome-deck:overlay-whoosh-ready";
export const OVERLAY_WHOOSH_PING_TYPE = "chrome-deck:overlay-whoosh-ping";

export type OverlayWhooshPlayMessage = {
  type: typeof OVERLAY_WHOOSH_PLAY_TYPE;
  voice: SoundVoice;
  volume: number;
};

const VOICES = new Set<string>(SOUND_VOICES);

export function overlayWhooshPlayMessage(
  voice: SoundVoice,
  volume: number,
): OverlayWhooshPlayMessage {
  return { type: OVERLAY_WHOOSH_PLAY_TYPE, voice, volume };
}

export function isOverlayWhooshPlayMessage(raw: unknown): raw is OverlayWhooshPlayMessage {
  const message = raw as { type?: unknown; voice?: unknown; volume?: unknown } | null;
  return (
    message?.type === OVERLAY_WHOOSH_PLAY_TYPE &&
    typeof message.voice === "string" &&
    VOICES.has(message.voice) &&
    typeof message.volume === "number"
  );
}

export function isOverlayWhooshReadyMessage(raw: unknown): boolean {
  return (raw as { type?: unknown } | null)?.type === OVERLAY_WHOOSH_READY_TYPE;
}

export function isOverlayWhooshPingMessage(raw: unknown): boolean {
  return (raw as { type?: unknown } | null)?.type === OVERLAY_WHOOSH_PING_TYPE;
}
