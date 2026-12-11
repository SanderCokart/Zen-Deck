import { memo } from "preact/compat";
import { stripTimerPrefix } from "../../../timers/model/timer";
import { TimerCountdown } from "../../../timers/ui/TimerCountdown";
import { TimerForm } from "../../../timers/ui/TimerForm";
import { hostname } from "../lib/format";
import { entryTextClass } from "../lib/styles";
import { TabActions } from "./TabActions";
import type { DisplaySettings } from "../../../settings/model/display-settings";
import { tabActionFlags } from "../../../settings/model/complexity";
import { NowTag } from "./NowTag";
import type { TabInfo, TabTimer, TrafficLight } from "../../../../shared/types";
import {
  formatTabDisplayTitle,
  isEssentialTab,
  isPinnedTab,
  tabKey,
  type TabKey,
} from "../../../../shared/types";
import { PinBadge } from "./PinBadge";
import { cn } from "@browser-deck/ui/cn";
import { Led } from "@browser-deck/ui/primitives/Led";
import { TruncatedTip } from "@browser-deck/ui/primitives/Tooltip";

export const TabSearchRow = memo(function TabSearchRow({
  tab,
  timer,
  timerOpen,
  isTodo,
  light,
  statusMenuOpen,
  truncate,
  displayTitle,
  onToggleTimer,
  onOpenTimerPopup,
  onSetTimer,
  onClearTimer,
  onToggleTodo,
  onOpenStatusMenu,
  displaySettings,
  onOpenTab,
  onCloseTab,
}: {
  tab: TabInfo;
  timer?: TabTimer;
  timerOpen: boolean;
  isTodo: boolean;
  light?: TrafficLight;
  statusMenuOpen: boolean;
  truncate: boolean;
  displayTitle?: string;
  onToggleTimer: (tabId: TabKey) => void;
  onOpenTimerPopup: (tabId: TabKey) => void;
  onSetTimer: (tabId: TabKey, endAt: number, repeat?: TabTimer["repeat"]) => void;
  onClearTimer: (tabId: TabKey) => void;
  /** Marks the tab as todo, or as done (which removes the todo). */
  onToggleTodo: (tabId: TabKey) => void;
  onOpenStatusMenu: (tab: TabInfo, anchor: DOMRect) => void;
  displaySettings?: DisplaySettings;
  onOpenTab?: (tab: TabInfo) => void;
  onCloseTab?: (tab: TabInfo) => void;
}) {
  const tabId = tabKey(tab);

  return (
    <div
      class={cn("flex min-w-0 flex-1 flex-col", tab.loaded === false && "opacity-60")}
      data-unloaded={tab.loaded === false ? "" : undefined}
    >
      <div class="zs-row-line flex min-h-[var(--zen-row-height)] min-w-0 items-center gap-[var(--zen-space-3)]">
        {tab.favIconUrl && (
          <img src={tab.favIconUrl} alt="" class="size-[var(--zen-icon-lg)] shrink-0 rounded-md" />
        )}
        <TruncatedTip
          class={cn("zs-row-title", entryTextClass(truncate))}
          truncate={truncate}
          text={
            displayTitle ??
            formatTabDisplayTitle({
              ...tab,
              customLabel: stripTimerPrefix(tab.customLabel || ""),
            })
          }
        />
        {isPinnedTab(tab) && !isEssentialTab(tab) && <PinBadge />}
        {tab.active === true && <NowTag />}
        {!isEssentialTab(tab) && (
          <span class="zs-meta">
            {timer && displaySettings?.timers !== false && (
              <span class="zs-meta-timer zs-digits">
                <TimerCountdown endAt={timer.endAt} format="short" repeat={timer.repeat} />
              </span>
            )}
            <span class="max-w-[calc(var(--zen-font-size)*9)] truncate">
              {tab.workspaceName || hostname(tab.url)}
            </span>
          </span>
        )}
        {isTodo && <Led on class="zs-todo-dot" />}
      </div>
      <TabActions
        tab={tab}
        timer={timer}
        timerOpen={timerOpen}
        isTodo={isTodo}
        light={light}
        statusMenuOpen={statusMenuOpen}
        onToggleTodo={onToggleTodo}
        onOpenStatusMenu={onOpenStatusMenu}
        onToggleTimer={onToggleTimer}
        onOpenTimerPopup={onOpenTimerPopup}
        onOpenTab={onOpenTab}
        onCloseTab={onCloseTab}
        actions={displaySettings ? tabActionFlags(displaySettings) : undefined}
      />
      {timerOpen && displaySettings?.timers !== false && tabId !== undefined && (
        <div class="pb-[var(--zen-space-2)]">
          <TimerForm
            compact
            timer={timer}
            onSet={(endAt, repeat) => onSetTimer(tabId, endAt, repeat)}
            onClear={() => onClearTimer(tabId)}
          />
        </div>
      )}
    </div>
  );
});
