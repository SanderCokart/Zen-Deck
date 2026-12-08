import { NowTag } from "@/features/search/ui/components/NowTag";
import { TabSummary } from "@/shared/ui/TabSummary";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { errorMessage } from "@/shared/log";
import { uiScaleStyle } from "@/features/settings/model/ui-scale";
import { useDisplaySettings } from "@/features/search/ui/hooks/useDisplaySettings";
import { sendExtensionMessage, subscribeToSnapshotChanged } from "@/shared/messaging/client";
import {
  describeHostOverride,
  hostnameOf,
  setGroupEnabled,
  type HostOverrideScope,
} from "@/features/hosts/model/host-override";
import { applyHostsImport, type HostsImportItem } from "@/features/hosts/model/hosts-file";
import {
  applyRouteEdit,
  removeGroup,
  removeHostname,
  replaceGroup,
  type HostOverrideLists,
  type RouteDestination,
  type RouteSource,
} from "@/features/hosts/model/route-edit";
import { isRouted, unroutedSeenHosts } from "@/features/hosts/model/seen-hosts";
import { GroupEditor } from "@/features/hosts/ui/components/GroupEditor";
import { HostIcon } from "@/features/hosts/ui/components/HostIcon";
import { HostOverview } from "@/features/hosts/ui/components/HostOverview";
import { HostsImportPanel } from "@/features/hosts/ui/components/HostsImportPanel";
import { MotionConfig, motion } from "motion/react";
import {
  HOST_SWAP_TRANSITION,
  hostTabLayoutId,
  OtherTabsSection,
} from "@/features/hosts/ui/components/OtherTabsSection";
import { otherTabsWithRoutes } from "@/features/hosts/model/other-tabs";
import { ProxyFooter } from "@/features/hosts/ui/components/ProxyFooter";
import { RouteEditor } from "@/features/hosts/ui/components/RouteEditor";
import { SeenHostsSection } from "@/features/hosts/ui/components/SeenHostsSection";
import {
  linkButtonClass,
  overviewGridClass,
  overviewRowClass,
} from "@/features/hosts/ui/lib/styles";
import {
  formatTabDisplayTitle,
  isUsableTabId,
  type HostOverrideGroup,
  type HostProxyReport,
  type SeenHost,
  type TabHostOverrides,
  type TabInfo,
} from "@/shared/types";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { cn } from "@browser-deck/ui/cn";
import { themeColorStyle } from "@/features/settings/model/theme-colors";

/** Which editor is open in the overview: none, one for a hostname, or one for a group. */
type Editing =
  | { kind: "none" }
  | { kind: "route"; hostname: string; source?: RouteSource }
  | { kind: "group"; scope: HostOverrideScope; id: string };

const STATUS_POLL_MS = 2000;
/** Stands in for the tab when the popup was opened without one. */
const NO_TAB = -1;
const UNDO_MS = 6000;

interface UndoState {
  message: string;
  previous: HostOverrideLists;
}

export interface HostOverridesPopupProps {
  /** The tab whose routes to edit; without one the popup lists every tab's routes. */
  tabId?: number;
  onClose: () => void;
  /** Shown inside the omnibar, which already sets the sizing tokens and text colour. */
  embedded?: boolean;
  /**
   * Called when the user picks another tab from the "Other tabs" list; the
   * parent then passes that tab as `tabId`. Without it the popup switches tabs itself.
   */
  onSelectTab?: (tabId: number) => void;
}

export function HostOverridesPopup({
  tabId: initialTabId,
  onClose,
  embedded = false,
  onSelectTab,
}: HostOverridesPopupProps) {
  const [ownTabId, setOwnTabId] = useState(initialTabId);
  useEffect(() => setOwnTabId(initialTabId), [initialTabId]);
  const requestedTabId = onSelectTab ? initialTabId : ownTabId;
  // NO_TAB when opened without a tab: the popup then lists every tab's routes.
  const tabId = isUsableTabId(requestedTabId) ? requestedTabId : NO_TAB;
  const selectTab = onSelectTab ?? setOwnTabId;
  /** The last tab details and own groups loaded, with the tab they were loaded for. */
  const [loadedTab, setLoadedTab] = useState<{ tabId: number; tab: TabInfo }>();
  const [allTabOverrides, setAllTabOverrides] = useState<TabHostOverrides[]>([]);
  const [otherTabs, setOtherTabs] = useState<Map<number, TabInfo>>(new Map());
  const [activeTabId, setActiveTabId] = useState<number>();
  const [loadedGroups, setLoadedGroups] = useState<{
    tabId: number;
    groups: HostOverrideGroup[];
  }>();
  const [globalGroups, setGlobalGroups] = useState<HostOverrideGroup[]>([]);
  const [proxyReport, setProxyReport] = useState<HostProxyReport>({ logPath: "", proxies: [] });
  const [seenHosts, setSeenHosts] = useState<SeenHost[]>([]);
  const [editing, setEditing] = useState<Editing>({ kind: "none" });
  const [importing, setImporting] = useState(false);
  const [undo, setUndo] = useState<UndoState>();
  const [error, setError] = useState<string>();
  const undoTimer = useRef<number | undefined>(undefined);
  const { displaySettings } = useDisplaySettings();
  const theme = useResolvedTheme(displaySettings.theme);
  const validTab = tabId !== NO_TAB;
  const busy = editing.kind !== "none" || importing;
  /**
   * The viewed tab and its groups. Right after a switch they come from the
   * "Other tabs" data already on screen, so the tab's card can move into the
   * header in the same frame instead of waiting for its own fetch.
   */
  const tab = !validTab
    ? undefined
    : loadedTab?.tabId === tabId
      ? loadedTab.tab
      : (otherTabs.get(tabId) ?? loadedTab?.tab);
  const tabGroups = !validTab
    ? []
    : loadedGroups?.tabId === tabId
      ? loadedGroups.groups
      : (allTabOverrides.find((entry) => entry.tabId === tabId)?.groups ?? []);

  useEffect(() => {
    let cancelled = false;
    // The tab loads on its own so the header names it even when the
    // override lists cannot be read. Without a tab only the shared lists load.
    const load = () =>
      Promise.all([
        validTab
          ? sendExtensionMessage({ type: "getTab", tabId })
              .then((nextTab) => {
                if (!cancelled) {
                  setLoadedTab({ tabId, tab: nextTab });
                }
              })
              .catch((reason) => debugError("Could not load the host override tab:", reason))
          : undefined,
        Promise.all([
          validTab ? sendExtensionMessage({ type: "getHostOverrides", tabId }) : [],
          sendExtensionMessage({ type: "getGlobalHostOverrides" }),
        ])
          .then(([nextTabGroups, nextGlobalGroups]) => {
            if (!cancelled) {
              if (validTab) {
                setLoadedGroups({ tabId, groups: nextTabGroups });
              }
              setGlobalGroups(nextGlobalGroups);
            }
          })
          .catch((reason) => {
            debugError("Could not load host overrides:", reason);
            if (!cancelled) {
              setError("Make sure the extension is enabled in Zen Browser.");
            }
          }),
        // Every tab's own routes, so the other tabs' mappings show here too, and
        // the active tab, which "Back to current tab" returns to.
        sendExtensionMessage({ type: "getAllTabHostOverrides" })
          .then(async (all) => {
            // Every tab with routes, the viewed one included, so switching tabs can
            // show the next tab's card at once and move this one into the list.
            const others = all.filter((entry) => entry.groups.length > 0);
            const loaded = await Promise.all(
              others.map((entry) =>
                sendExtensionMessage({ type: "getTab", tabId: entry.tabId }).catch(() => undefined),
              ),
            );
            if (!cancelled) {
              setAllTabOverrides(all);
              setOtherTabs(
                new Map(
                  loaded.flatMap((info) =>
                    typeof info?.id === "number" ? [[info.id, info] as const] : [],
                  ),
                ),
              );
            }
          })
          .catch((reason) => debugError("Could not load every tab's host overrides:", reason)),
        sendExtensionMessage({ type: "getTabs" })
          .then((tabs) => {
            if (!cancelled) {
              setActiveTabId(tabs.find((candidate) => candidate.active === true)?.id ?? undefined);
            }
          })
          .catch(() => undefined),
      ]);

    void load();
    const unsubscribe = subscribeToSnapshotChanged(() => {
      void load();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [tabId, validTab]);

  // The proxy's counters and the hosts the tab contacts change all the time, so poll.
  useEffect(() => {
    let cancelled = false;
    // Seen hosts belong to one tab; without a tab only the proxy status polls.
    if (!validTab) {
      setSeenHosts([]);
    }
    const poll = () => {
      sendExtensionMessage({ type: "getHostProxyStatus" })
        .then((report) => {
          if (!cancelled) {
            setProxyReport(report);
          }
        })
        .catch(() => undefined);
      if (!validTab) {
        return;
      }
      sendExtensionMessage({ type: "getSeenHosts", tabId })
        .then((hosts) => {
          if (!cancelled) {
            setSeenHosts(hosts);
          }
        })
        .catch(() => undefined);
    };
    poll();
    const id = window.setInterval(poll, STATUS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [tabId, validTab]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      // Inside the omnibar, Escape closes the whole omnibar, except in an editor,
      // where it closes just the editor.
      const inEditor =
        event.target instanceof Element && event.target.closest("[data-host-editor]");
      if (embedded && !inEditor) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (busy) {
        setEditing({ kind: "none" });
        setImporting(false);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [embedded, busy, onClose]);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // Another tab's routes start from a clean slate: no open editor, undo or hosts seen.
  useEffect(() => {
    setEditing({ kind: "none" });
    setImporting(false);
    setUndo(undefined);
    setSeenHosts([]);
  }, [tabId]);

  /** Turns a group of another tab on or off; that tab's other groups stay as they are. */
  const toggleOtherTabGroup = async (
    otherTabId: number,
    group: HostOverrideGroup,
    enabled: boolean,
  ) => {
    const current = allTabOverrides.find((entry) => entry.tabId === otherTabId)?.groups;
    if (!current) {
      return;
    }
    try {
      const saved = await sendExtensionMessage({
        type: "setHostOverrides",
        tabId: otherTabId,
        groups: setGroupEnabled(current, enabled, group.id),
      });
      setAllTabOverrides((all) =>
        all.map((entry) => (entry.tabId === otherTabId ? { ...entry, groups: saved } : entry)),
      );
      setError(undefined);
    } catch (reason) {
      debugError("Could not save host overrides:", reason);
      setError(errorMessage(reason, "Could not save the host overrides."));
    }
  };

  const lists: HostOverrideLists = { tab: tabGroups, global: globalGroups };

  /**
   * Saves whichever of the two lists changed. Resolves to an error message for
   * the user, or nothing when everything was saved.
   */
  const commit = useCallback(
    async (next: HostOverrideLists, previous: HostOverrideLists): Promise<string | undefined> => {
      try {
        if (JSON.stringify(next.tab) !== JSON.stringify(previous.tab)) {
          const saved = await sendExtensionMessage({
            type: "setHostOverrides",
            tabId,
            groups: next.tab,
          });
          setLoadedGroups({ tabId, groups: saved });
          // Keep the all-tabs list in step, so this tab's card is current when the view moves on.
          setAllTabOverrides((all) =>
            all.some((entry) => entry.tabId === tabId)
              ? all.map((entry) => (entry.tabId === tabId ? { tabId, groups: saved } : entry))
              : [...all, { tabId, groups: saved }],
          );
        }
        if (JSON.stringify(next.global) !== JSON.stringify(previous.global)) {
          setGlobalGroups(
            await sendExtensionMessage({ type: "setGlobalHostOverrides", groups: next.global }),
          );
        }
        setError(undefined);
        return undefined;
      } catch (reason) {
        debugError("Could not save host overrides:", reason);
        return errorMessage(reason, "Could not save the host overrides.");
      }
    },
    [tabId],
  );

  /** A save from the overview itself (not an editor): failures show at the bottom. */
  const commitQuietly = async (next: HostOverrideLists) => {
    const failure = await commit(next, lists);
    if (failure) {
      setError(failure);
    }
    return failure === undefined;
  };

  /** Saves a delete and offers to put both lists back for a few seconds. */
  const commitWithUndo = async (next: HostOverrideLists, message: string) => {
    const previous = lists;
    if (!(await commitQuietly(next))) {
      return;
    }
    window.clearTimeout(undoTimer.current);
    setUndo({ message, previous });
    undoTimer.current = window.setTimeout(() => setUndo(undefined), UNDO_MS);
  };

  const restore = async () => {
    if (!undo) {
      return;
    }
    window.clearTimeout(undoTimer.current);
    const { previous } = undo;
    setUndo(undefined);
    await commitQuietly(previous);
  };

  const finishEdit = (failure: string | undefined): string | undefined => {
    if (!failure) {
      setEditing({ kind: "none" });
      setImporting(false);
    }
    return failure;
  };

  const tabHostname = tab ? hostnameOf(tab.url) : "";
  const unrouted = unroutedSeenHosts(seenHosts, tabGroups, globalGroups, tabHostname);
  const pageRouted = tabHostname !== "" && isRouted(tabGroups, globalGroups, tabHostname);
  const showBack = tab?.active !== true && activeTabId !== undefined && activeTabId !== tabId;
  const otherTabEntries = otherTabsWithRoutes(allTabOverrides, tabId);

  const saveRoute = async (hostname: string, destination: RouteDestination, source?: RouteSource) =>
    finishEdit(await commit(applyRouteEdit(lists, hostname, destination, source), lists));

  const renderRouteEditor = (initialHostname: string, source?: RouteSource) => (
    <RouteEditor
      key={
        source ? `${source.scope}:${source.groupId}:${source.hostname}` : `new:${initialHostname}`
      }
      initialHostname={initialHostname}
      source={source}
      tabGroups={tabGroups}
      globalGroups={globalGroups}
      onSave={saveRoute}
      onDelete={
        source
          ? () => {
              setEditing({ kind: "none" });
              void deleteHostname(source);
            }
          : undefined
      }
      onCancel={() => setEditing({ kind: "none" })}
      allowTabScope={validTab}
    />
  );

  const deleteHostname = (source: RouteSource) =>
    commitWithUndo(
      {
        ...lists,
        [source.scope]: removeHostname(lists[source.scope], source.groupId, source.hostname),
      },
      `Removed ${source.hostname}`,
    );

  const deleteGroup = (scope: HostOverrideScope, group: HostOverrideGroup) =>
    commitWithUndo(
      { ...lists, [scope]: removeGroup(lists[scope], group.id) },
      `Removed ${describeHostOverride(group)}`,
    );

  const importHosts = async (scope: HostOverrideScope, plan: HostsImportItem[]) =>
    finishEdit(await commit({ ...lists, [scope]: applyHostsImport(lists[scope], plan) }, lists));

  return (
    <div
      class={cn(
        "flex flex-col gap-[var(--zen-space-3)]",
        !embedded && "zs-chassis min-h-screen p-[var(--zen-space-3)]",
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
      {/*
       * Switching tabs moves cards the way reordering todos does: the chosen
       * tab's card flies from "Other tabs" into the header and the tab it
       * replaces drops into the list (shared layout IDs), while the new routes
       * rise in underneath.
       */}
      <MotionConfig reducedMotion="user" transition={HOST_SWAP_TRANSITION}>
        <div class="flex flex-col gap-[var(--zen-space-3)]">
          <header data-testid="zen-hosts-header" class="flex flex-col gap-[var(--zen-space-2)]">
            <h1 class="m-0 flex items-center gap-[var(--zen-space-2)] text-[length:var(--zen-text-md)] font-semibold">
              <HostIcon name="workflow" />
              Host overrides
            </h1>
            {validTab && (
              <motion.div
                key={tabId}
                layout="position"
                layoutId={hostTabLayoutId(tabId)}
                className="relative z-10"
              >
                <TabSummary
                  label="Routes for"
                  tab={tab}
                  title={tab ? formatTabDisplayTitle(tab) : "Loading tab…"}
                  badge={tab?.active === true && <NowTag />}
                />
              </motion.div>
            )}
            {!validTab && (
              <p class="text-zen-subtle m-0 text-[length:var(--zen-text-sm)]">
                No tab in focus. Showing the routes for all tabs and each tab's own routes.
              </p>
            )}
            {showBack && (
              <button
                type="button"
                class={cn(linkButtonClass, "self-start")}
                onClick={() => activeTabId !== undefined && selectTab(activeTabId)}
              >
                {validTab ? "Back to current tab" : "Go to current tab"}
              </button>
            )}
          </header>

          <hr class="border-zen-line-soft m-0 w-full border-0 border-t" />

          {importing ? (
            <HostsImportPanel
              tabGroups={tabGroups}
              globalGroups={globalGroups}
              onImport={importHosts}
              onCancel={() => setImporting(false)}
            />
          ) : (
            <>
              <motion.div
                key={tabId}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <HostOverview
                  tabGroups={tabGroups}
                  globalGroups={globalGroups}
                  tabFavIconUrl={tab?.favIconUrl}
                  renderRowEditor={(source) =>
                    editing.kind === "route" &&
                    editing.source?.scope === source.scope &&
                    editing.source.groupId === source.groupId &&
                    editing.source.hostname === source.hostname
                      ? renderRouteEditor(source.hostname, source)
                      : null
                  }
                  renderGroupEditor={(scope, group) =>
                    editing.kind === "group" &&
                    editing.scope === scope &&
                    editing.id === group.id ? (
                      <GroupEditor
                        group={group}
                        scope={scope}
                        onSave={async (updated, nextScope) =>
                          finishEdit(
                            await commit(replaceGroup(lists, scope, updated, nextScope), lists),
                          )
                        }
                        onDelete={() => {
                          setEditing({ kind: "none" });
                          void deleteGroup(scope, group);
                        }}
                        onCancel={() => setEditing({ kind: "none" })}
                      />
                    ) : null
                  }
                  onToggle={(scope, group, enabled) => {
                    void commitQuietly({
                      ...lists,
                      [scope]: setGroupEnabled(lists[scope], enabled, group.id),
                    });
                  }}
                  onEditGroup={(scope, group) => {
                    setError(undefined);
                    setEditing({ kind: "group", scope, id: group.id });
                  }}
                  onEditHostname={(source) => {
                    setError(undefined);
                    setEditing({ kind: "route", hostname: source.hostname, source });
                  }}
                  onDeleteHostname={(source) => void deleteHostname(source)}
                />
              </motion.div>

              {editing.kind === "route" && !editing.source ? (
                renderRouteEditor(editing.hostname)
              ) : (
                <div class={cn(overviewGridClass)}>
                  <div class={overviewRowClass}>
                    <span class="text-zen-faint justify-self-center" aria-hidden="true">
                      <HostIcon name="plus" />
                    </span>
                    <button
                      type="button"
                      class={cn(linkButtonClass, "col-span-3 text-left")}
                      disabled={validTab && !tab}
                      onClick={() => {
                        setError(undefined);
                        setEditing({ kind: "route", hostname: tabHostname });
                      }}
                    >
                      Add route
                    </button>
                  </div>
                </div>
              )}

              {otherTabEntries.length > 0 && (
                <>
                  <hr class="border-zen-line-soft m-0 w-full border-0 border-t" />
                  <OtherTabsSection
                    entries={otherTabEntries}
                    tabs={otherTabs}
                    title={validTab ? "Other tabs" : "Tabs"}
                    onSelectTab={selectTab}
                    onToggle={(otherTabId, group, enabled) =>
                      void toggleOtherTabGroup(otherTabId, group, enabled)
                    }
                  />
                </>
              )}

              <hr class="border-zen-line-soft m-0 w-full border-0 border-t" />
              <SeenHostsSection
                hosts={unrouted}
                pageRouted={pageRouted}
                onRoute={(hostname) => {
                  setError(undefined);
                  setEditing({ kind: "route", hostname });
                }}
              />
              {unrouted.length > 0 && (
                <hr class="border-zen-line-soft m-0 w-full border-0 border-t" />
              )}

              {error && (
                <p class="text-zen-danger m-0 text-[length:var(--zen-text-sm)]" role="alert">
                  {error}
                </p>
              )}

              <ProxyFooter report={proxyReport} onPasteHostsFile={() => setImporting(true)} />
            </>
          )}
        </div>
      </MotionConfig>

      {undo && (
        <div
          class="zs-well flex items-center justify-between gap-[var(--zen-space-3)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-2)] text-[length:var(--zen-text-sm)]"
          role="status"
        >
          <span class="min-w-0 truncate">{undo.message}</span>
          <button type="button" class={linkButtonClass} onClick={() => void restore()}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
