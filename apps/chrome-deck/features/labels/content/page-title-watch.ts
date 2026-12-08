/**
 * MAIN-world watch: wrap document.title so page scripts cannot keep a title
 * that is not the stored name, and poll in case a write bypasses the setter.
 */
import { PAGE_TITLE_WATCH_SOURCE } from "@/features/labels/tab-label-bridge";

export type PageTitleWatchMessage = {
  source: typeof PAGE_TITLE_WATCH_SOURCE;
  name: string | null;
};

export type PageTitleWatch = {
  setName(name: string | null): void;
  stop(): void;
};

const FLAG = "__chromeDeckPageTitleWatch";

export function isPageTitleWatchMessage(data: unknown): data is PageTitleWatchMessage {
  return (
    data != null &&
    typeof data === "object" &&
    (data as { source?: unknown }).source === PAGE_TITLE_WATCH_SOURCE &&
    "name" in data
  );
}

export function installPageTitleWatch(win: Window): PageTitleWatch {
  const holder = win as Window & { [FLAG]?: PageTitleWatch };
  if (holder[FLAG]) return holder[FLAG];

  let custom: string | null = null;
  const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, "title");
  const read = () =>
    descriptor?.get ? String(descriptor.get.call(win.document)) : win.document.title;
  const write = (value: string) => {
    if (descriptor?.set) descriptor.set.call(win.document, value);
    else win.document.title = value;
  };

  const enforce = () => {
    if (custom && read() !== custom) write(custom);
  };

  if (descriptor?.get && descriptor?.set) {
    Object.defineProperty(Document.prototype, "title", {
      configurable: true,
      enumerable: descriptor.enumerable,
      get() {
        return custom ?? descriptor.get!.call(this);
      },
      set(value: string) {
        if (custom) {
          descriptor.set!.call(this, custom);
          return;
        }
        descriptor.set!.call(this, value);
      },
    });
  }

  const observer = new MutationObserver(enforce);
  const root = win.document.head ?? win.document.documentElement;
  if (root) observer.observe(root, { subtree: true, childList: true, characterData: true });
  const timer = win.setInterval(enforce, 250);

  const api: PageTitleWatch = {
    setName(name) {
      custom = name?.trim() ? name : null;
      enforce();
    },
    stop() {
      win.clearInterval(timer);
      observer.disconnect();
    },
  };

  win.addEventListener("message", (event) => {
    if (event.source !== win) return;
    if (!isPageTitleWatchMessage(event.data)) return;
    api.setName(event.data.name);
  });

  holder[FLAG] = api;
  return api;
}
