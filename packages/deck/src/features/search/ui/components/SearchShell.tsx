import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { DisplaySettings } from "../../../settings/model/display-settings";
import {
  createOpenMotionController,
  isOpenMotionEnabled,
  openTransitionVoice,
  type OpenMotionController,
} from "../lib/open-motion";
import { useCtrlWheelFontSize } from "../hooks/useCtrlWheelFontSize";
import { themeColorStyle } from "../../../settings/model/theme-colors";
import { uiScaleStyle } from "../../../settings/model/ui-scale";
import type { SearchLayout } from "../types";
import { SoundProvider, type SoundApi } from "@browser-deck/ui/sound/SoundContext";
import { keyPressVoice } from "@browser-deck/ui/sound/key-press-voice";
import { usePageZoom } from "../hooks/usePageZoom";
import { useResolvedTheme } from "@browser-deck/ui/theme";

/**
 * The outer frame for both search surfaces.
 *
 * The overlay carries `data-zen-ui` and `uiScaleStyle`, so font size, density,
 * and the gap sliders drive the tokens in `packages/ui/src/styles.css`. The toolbar
 * popup carries `data-zen-ui="popup"`, which pins those tokens to a fixed
 * compact size and never reads the sliders. Custom colours still apply.
 */
/**
 * Overlay shape by column count: one tab column is square, two (tabs and
 * todos) is 3:2, and three (tabs, issues and todos) is 2:1.
 */
export type OmnibarAspect = "1/1" | "3/2" | "2/1";
export type OmnibarChassis = "spotlight" | "fullscreen" | "setup" | "sidepanel";

export function SearchShell({
  layout,
  onClose,
  onRequestClose,
  displaySettings,
  aspect = "1/1",
  chassis,
  open = true,
  sound,
  /** 0 while the preloaded omnibar is hidden. Increments on each reveal. */
  shownGeneration,
  /** Increments when the overlay should animate out before calling `onClose`. */
  closeRequest = 0,
  /** Empty chrome (column leftover, chassis gutter) can reclaim search focus. */
  onEmptySpaceMouseDown,
  playOpenTransitionSound = true,
  children,
}: {
  layout: SearchLayout;
  onClose: () => void;
  onRequestClose?: () => void;
  displaySettings: DisplaySettings;
  aspect?: OmnibarAspect;
  /** Override Spotlight/fullscreen. Setup is a detached first-run card. */
  chassis?: OmnibarChassis;
  open?: boolean;
  /** The sound player for everything inside; silent when left out. */
  sound?: SoundApi;
  shownGeneration?: number;
  closeRequest?: number;
  onEmptySpaceMouseDown?: (event: MouseEvent) => void;
  /** When false, enter/exit motion still runs but this surface stays silent. */
  playOpenTransitionSound?: boolean;
  children: ComponentChildren;
}) {
  const theme = useResolvedTheme(displaySettings.theme);
  const colors = themeColorStyle(theme, displaySettings);
  const backgroundPercent = Math.round(displaySettings.backgroundOpacity * 100);
  // Only the overlay needs the zoom: it holds its size on screen.
  const zoom = usePageZoom(layout === "overlay" || layout === "newtab");
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [scrim, setScrim] = useState<HTMLDivElement | null>(null);
  const [chassisEl, setChassisEl] = useState<HTMLDivElement | null>(null);
  const controller = useRef<OpenMotionController | undefined>(undefined);
  controller.current ??= createOpenMotionController();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const seenGeneration = useRef<number | undefined>(undefined);
  const seenCloseRequest = useRef(closeRequest);
  const playedInPage = useRef(false);
  const exiting = useRef(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  // Ctrl + wheel changes the font size on the overlay; the popup's size is fixed.
  useCtrlWheelFontSize(
    overlay,
    displaySettings,
    layout === "overlay" || layout === "newtab",
    sound,
  );

  useEffect(() => () => controller.current?.dispose(), []);

  useLayoutEffect(() => {
    if (layout !== "overlay" || !scrim || !chassisEl) return;
    if (!open || shownGeneration === 0) return;
    if (shownGeneration === undefined) {
      if (playedInPage.current) return;
      playedInPage.current = true;
    } else if (seenGeneration.current === shownGeneration) {
      return;
    } else {
      seenGeneration.current = shownGeneration;
    }
    exiting.current = false;
    if (playOpenTransitionSound) {
      soundRef.current?.play(
        openTransitionVoice(displaySettings.openTransition, displaySettings.openTransitionMs, "in"),
      );
    }
    if (!isOpenMotionEnabled(displaySettings.openTransition, displaySettings.openTransitionMs)) {
      controller.current?.reset(scrim, chassisEl);
      return;
    }
    void controller.current?.enter(
      scrim,
      chassisEl,
      displaySettings.openTransition,
      displaySettings.openTransitionMs,
    );
  }, [
    chassisEl,
    displaySettings.openTransition,
    displaySettings.openTransitionMs,
    layout,
    open,
    playOpenTransitionSound,
    scrim,
    shownGeneration,
  ]);

  useLayoutEffect(() => {
    if (layout !== "overlay" || closeRequest === seenCloseRequest.current) return;
    seenCloseRequest.current = closeRequest;
    if (playOpenTransitionSound) {
      soundRef.current?.play(
        openTransitionVoice(displaySettings.openTransition, displaySettings.openTransitionMs, "out"),
      );
    }
    if (!isOpenMotionEnabled(displaySettings.openTransition, displaySettings.openTransitionMs)) {
      onCloseRef.current();
      return;
    }
    exiting.current = true;
    void controller.current
      ?.exit(scrim, chassisEl, displaySettings.openTransition, displaySettings.openTransitionMs)
      .then((finished) => {
        if (finished) onCloseRef.current();
      });
  }, [
    chassisEl,
    closeRequest,
    displaySettings.openTransition,
    displaySettings.openTransitionMs,
    layout,
    playOpenTransitionSound,
    scrim,
  ]);

  // Presses are heard on the way down and up, from one listener for the whole surface.
  const onPointerDown = (event: PointerEvent) => {
    if (exiting.current) return;
    const voice = keyPressVoice(event.target, false);
    if (voice) sound?.play(voice);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (exiting.current) return;
    const voice = keyPressVoice(event.target, true);
    if (voice) sound?.play(voice);
  };
  const onMouseDown = (event: MouseEvent) => {
    if (exiting.current) return;
    onEmptySpaceMouseDown?.(event);
  };

  const frame = (content: ComponentChildren) =>
    sound ? <SoundProvider sound={sound}>{content}</SoundProvider> : <>{content}</>;

  if (layout === "popup") {
    return frame(
      <div
        class="zs-chassis flex h-full min-h-0 cursor-text flex-col p-[var(--zen-space-2)]"
        data-zen-ui="popup"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onMouseDown={onMouseDown}
        onContextMenu={(event) => event.preventDefault()}
        data-theme={theme}
        style={{ colorScheme: theme, ...colors }}
      >
        {children}
      </div>,
    );
  }

  // First-run setup on New Tab uses the overlay's detached setup chassis.
  if (layout === "sidepanel" || (layout === "newtab" && chassis !== "setup")) {
    return frame(
      <div
        ref={layout === "newtab" ? setOverlay : undefined}
        class="zs-chassis flex h-full min-h-0 cursor-text flex-col overflow-hidden p-[var(--zen-space-5)]"
        data-zen-ui
        data-omnibar
        data-omnibar-layout={layout === "newtab" ? "fullscreen" : "sidepanel"}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onMouseDown={onMouseDown}
        onContextMenu={(event) => event.preventDefault()}
        data-theme={theme}
        style={{
          ...uiScaleStyle(displaySettings, "overlay", layout === "newtab" ? zoom : undefined),
          colorScheme: theme,
          ...colors,
        }}
      >
        {children}
      </div>,
    );
  }

  return frame(
    <div
      ref={setOverlay}
      class="relative flex h-full w-full items-center justify-center overflow-hidden"
      onContextMenu={(event) => event.preventDefault()}
      data-zen-ui
      data-theme={theme}
      data-omnibar-stage={open ? "open" : "loading"}
      data-open-transition={displaySettings.openTransition}
      style={{
        ...uiScaleStyle(displaySettings, "overlay", zoom),
        "--zs-bg-opacity": String(backgroundPercent / 100),
        colorScheme: theme,
        ...colors,
      }}
    >
      <div
        ref={setScrim}
        class="bg-zen-overlay absolute inset-0"
        data-omnibar-scrim
        onClick={onRequestClose ?? onClose}
        style={{
          // A live backdrop blur is resampled on every hover in Firefox, which
          // drops frames on a high-refresh display. The scrim dims the page on its own.
          backgroundColor: `color-mix(in srgb, var(--zs-scrim) ${backgroundPercent}%, transparent)`,
        }}
      />
      <div
        ref={setChassisEl}
        class="zs-chassis relative z-10 flex min-h-0 shrink-0 cursor-text flex-col overflow-hidden p-[var(--zen-space-6)] shadow-[0_8px_32px_rgba(0,0,0,0.5)]"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onMouseDown={onMouseDown}
        data-omnibar
        data-omnibar-layout={chassis ?? (displaySettings.fullscreen ? "fullscreen" : "spotlight")}
        data-omnibar-aspect={aspect}
      >
        {children}
      </div>
    </div>,
  );
}
