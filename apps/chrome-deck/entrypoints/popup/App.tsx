import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { asUrl, rankTabs, type SearchTab } from "@browser-deck/core/search/ranking";
import { Favicon } from "@browser-deck/ui/Favicon";

/** The page runs in the toolbar popup, or framed by the in-page overlay. */
export const IN_OVERLAY = new URLSearchParams(location.search).has("overlay");

/** The window that opened the search; new tabs and searches go there. */
const originWindowId = (await browser.windows.getCurrent()).id;

/** Closes the popup, or asks the overlay's content script to remove the frame. */
export function dismiss() {
  if (IN_OVERLAY) window.parent.postMessage({ type: "chrome-deck:close" }, "*");
  else window.close();
}

async function readTabs(): Promise<SearchTab[]> {
  const tabs = await browser.tabs.query({ windowType: "normal" });
  return tabs
    .filter((t) => t.id != null)
    .map((t) => ({
      id: t.id!,
      windowId: t.windowId,
      title: t.title || t.url || "Untitled",
      url: t.url ?? t.pendingUrl ?? "",
      favIconUrl: t.favIconUrl,
      pinned: t.pinned,
      active: t.active,
      lastAccessed: t.lastAccessed,
    }));
}

async function switchTo(tab: SearchTab) {
  // Remove the overlay first, or it stays open in the tab we leave.
  dismiss();
  await browser.tabs.update(tab.id, { active: true });
  await browser.windows.update(tab.windowId, { focused: true });
}

async function openOrSearch(text: string) {
  dismiss();
  const url = asUrl(text);
  if (url) {
    await browser.tabs.create({ url, windowId: originWindowId });
  } else {
    const tab = await browser.tabs.create({ windowId: originWindowId });
    // Uses the user's default search engine.
    await browser.search.query({ text, tabId: tab.id });
  }
}

export function App() {
  const [tabs, setTabs] = useState<SearchTab[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    void readTabs().then(setTabs);
  }, []);

  const results = useMemo(() => rankTabs(tabs, query), [tabs, query]);
  const hasQuery = query.trim() !== "";
  // The last row is "search the web" whenever something is typed.
  const rowCount = results.length + (hasQuery ? 1 : 0);

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    listRef.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const activate = (index: number) => {
    const tab = results[index];
    if (tab) void switchTo(tab);
    else if (hasQuery) void openOrSearch(query);
  };

  const closeTab = async (index: number) => {
    const tab = results[index];
    if (!tab) return;
    await browser.tabs.remove(tab.id);
    setTabs((all) => all.filter((t) => t.id !== tab.id));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, Math.max(rowCount - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      activate(e.shiftKey ? results.length : selected);
    } else if (e.key === "Escape") {
      dismiss();
    } else if (e.key === "Delete" && e.ctrlKey) {
      e.preventDefault();
      void closeTab(selected);
    }
  };

  const rowClass = (i: number) =>
    `flex cursor-pointer items-center gap-3 px-4 py-2 ${i === selected ? "bg-zinc-700" : "hover:bg-zinc-800"}`;

  return (
    <div class={IN_OVERLAY ? "flex h-screen flex-col" : "flex max-h-[600px] flex-col"}>
      <input
        autoFocus
        class="border-b border-zinc-700 bg-transparent px-4 py-3 text-lg outline-none placeholder:text-zinc-500"
        placeholder="Search tabs, or type a URL"
        value={query}
        onInput={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
      <ul ref={listRef} class="min-h-0 flex-1 overflow-y-auto py-1">
        {results.map((tab, i) => (
          <li
            key={tab.id}
            class={rowClass(i)}
            onMouseMove={() => setSelected(i)}
            onClick={() => activate(i)}
          >
            <Favicon src={tab.favIconUrl} />
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm">{tab.title}</div>
              <div class="truncate text-xs text-zinc-400">{tab.url}</div>
            </div>
            {tab.pinned && <span class="text-xs text-zinc-400">pinned</span>}
            {tab.active && <span class="text-xs text-emerald-400">current</span>}
          </li>
        ))}
        {hasQuery && (
          <li
            class={`${rowClass(results.length)} text-sm`}
            onMouseMove={() => setSelected(results.length)}
            onClick={() => activate(results.length)}
          >
            <span class="size-4 shrink-0 text-center">↗</span>
            {asUrl(query) ? `Open ${asUrl(query)}` : `Search the web for "${query}"`}
          </li>
        )}
      </ul>
      <div class="border-t border-zinc-700 px-4 py-1.5 text-xs text-zinc-500">
        ↑↓ select · Enter switch · Shift+Enter search web · Ctrl+Del close tab · Esc dismiss
      </div>
    </div>
  );
}
