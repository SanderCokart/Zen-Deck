import { openTransitionVoice } from "@browser-deck/deck/features/search/ui/lib/open-motion";
import { readDisplaySettings } from "@browser-deck/deck/features/settings/model/display-settings";
import { createSoundEngine, type SoundEngine } from "@browser-deck/ui/sound/engine";

/**
 * Chrome injects the overlay from a keyboard command, which is a user
 * gesture. The search itself lives in an extension iframe, which does not
 * inherit that gesture, so its AudioContext stays suspended. Create the
 * context in this document during the gesture, then play Zen's open/close
 * voices from here.
 */
export function createGestureAudioContext(): AudioContext | undefined {
  try {
    const scope = globalThis as unknown as {
      AudioContext?: new (options?: AudioContextOptions) => AudioContext;
      webkitAudioContext?: new () => AudioContext;
    };
    const ctx = scope.AudioContext
      ? new scope.AudioContext({ latencyHint: "interactive" })
      : scope.webkitAudioContext
        ? new scope.webkitAudioContext()
        : undefined;
    if (ctx?.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return undefined;
  }
}

export function createOverlayTransitionEngine(ctx: AudioContext): SoundEngine {
  return createSoundEngine({ volume: 1, createContext: () => ctx });
}

export async function playOverlayTransition(
  engine: SoundEngine | undefined,
  ctx: AudioContext | undefined,
  phase: "in" | "out",
): Promise<void> {
  if (!engine) return;
  if (ctx?.state === "suspended") await ctx.resume().catch(() => undefined);
  const settings = await readDisplaySettings();
  if (!settings.soundEnabled) return;
  engine.setVolume(settings.soundVolume);
  engine.play(
    openTransitionVoice(settings.openTransition, settings.openTransitionMs, phase),
  );
}
