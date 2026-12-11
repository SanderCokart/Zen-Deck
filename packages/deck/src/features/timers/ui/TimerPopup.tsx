import { useCallback, useEffect, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import {
  DEFAULT_DISPLAY_SETTINGS,
  readDisplaySettings,
  subscribeToDisplaySettingsChanged,
  type DisplaySettings,
} from "../../settings/model/display-settings";
import { themeColorStyle } from "../../settings/model/theme-colors";
import { uiScaleStyle } from "../../settings/model/ui-scale";
import { sendExtensionMessage, subscribeToSnapshotChanged } from "../../../shared/messaging/client";
import { formatTimerEndShort, stripTimerPrefix } from "../model/timer";
import { itemKey, tabRef, type TabKey } from "../../../shared/types";
import type { TabInfo, TabTimer } from "../../../shared/types";
import { formatTabDisplayTitle } from "../../../shared/types";
import { TimerForm } from "./TimerForm";
import { TabSummary } from "../../../shared/ui/TabSummary";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { cn } from "@browser-deck/ui/cn";

export interface TimerPopupProps {
  tabId: TabKey;
  onClose: () => void;
  /** Shown inside the omnibar, which already sets the sizing tokens and text colour. */
  embedded?: boolean;
}

export function TimerPopup({ tabId, onClose, embedded = false }: TimerPopupProps) {
  const [tab, setTab] = useState<TabInfo>();
  const [timer, setTimer] = useState<TabTimer>();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState<string>();
  const [previewEnd, setPreviewEnd] = useState<number>();
  const onPreview = useCallback((endAt: number) => setPreviewEnd(endAt), []);
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(DEFAULT_DISPLAY_SETTINGS);
  const theme = useResolvedTheme(displaySettings.theme);

  useEffect(() => {
    if (!browser.storage?.local) {
      return;
    }
    void readDisplaySettings()
      .then(setDisplaySettings)
      .catch(() => undefined);
    return subscribeToDisplaySettingsChanged(setDisplaySettings);
  }, []);

  useEffect(() => {
    if (typeof tabId === "number" && (!Number.isInteger(tabId) || tabId < 0)) {
      setError("Open this window from a tab to set a timer.");
      return;
    }

    let cancelled = false;
    const fail = (reason: unknown) => {
      debugError("Could not load custom timer popup:", reason);
      if (!cancelled) {
        setError("Make sure the extension is enabled in Zen Browser.");
      }
    };
    // The tab loads on its own so the header names it even when the
    // snapshot cannot be read.
    const load = () =>
      Promise.all([
        sendExtensionMessage({ type: "getTab", ...tabRef(tabId) })
          .then((nextTab) => {
            if (!cancelled) {
              setTab(nextTab);
            }
          })
          .catch(fail),
        sendExtensionMessage({ type: "getSnapshot" })
          .then((snapshot) => {
            if (!cancelled) {
              setTimer(snapshot.timers.find((item) => itemKey(item) === tabId));
            }
          })
          .catch(fail),
      ]);

    void load();
    const unsubscribe = subscribeToSnapshotChanged(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [tabId]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    // Inside the omnibar, Escape closes the whole omnibar instead.
    if (embedded) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [embedded, onClose]);

  const clear = () => {
    void sendExtensionMessage({ type: "clearTimer", ...tabRef(tabId) })
      .then(() => {
        setTimer(undefined);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Could not clear the timer."),
      );
  };

  return (
    <div
      class={cn(
        "flex min-h-0 flex-col gap-[var(--zen-space-4)]",
        embedded ? "min-h-full flex-1" : "zs-chassis h-screen p-[var(--zen-space-4)]",
      )}
      data-zen-ui={embedded ? undefined : true}
      data-theme={embedded ? undefined : theme}
      style={
        embedded
          ? undefined
          : {
              ...uiScaleStyle(displaySettings, "popup"),
              colorScheme: theme,
              ...themeColorStyle(theme, displaySettings),
            }
      }
    >
      <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-[var(--zen-space-4)] self-center">
        <div class="flex items-start justify-between gap-[var(--zen-space-4)]">
          <TabSummary
            plain
            label="Timer for"
            tab={tab}
            title={
              tab
                ? formatTabDisplayTitle({
                    ...tab,
                    customLabel: stripTimerPrefix(tab.customLabel || ""),
                  })
                : "Loading tab…"
            }
          />
          {previewEnd !== undefined && (
            <p class="text-zen-timer zs-digits m-0 shrink-0 pt-[var(--zen-space-4)] text-[length:var(--zen-text-lg)]">
              Ends {formatTimerEndShort(previewEnd)}
            </p>
          )}
        </div>
        <TimerForm
          timer={timer}
          now={now}
          disabled={!tab}
          error={error}
          onPreview={onPreview}
          onSet={(endAt, repeat) => {
            void sendExtensionMessage({ type: "setTimer", ...tabRef(tabId), endAt, repeat })
              .then(onClose)
              .catch((reason) => {
                debugError("Could not set custom timer:", reason);
                setError(reason instanceof Error ? reason.message : "Could not set the timer.");
              });
          }}
          onClear={clear}
        />
      </div>
    </div>
  );
}
