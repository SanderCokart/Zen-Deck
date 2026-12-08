import { deckTabHub } from "./hub";

/**
 * Keep Deck rows in step with Chrome tabs of normal windows. Closed tabs stay
 * as unattached rows. Strip order is ignored.
 */
export function registerDeckTabReconcile(hub = deckTabHub): void {
  const schedule = (() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void hub.reconcile();
      }, 50);
    };
  })();

  void hub.reconcile();
  browser.tabs.onCreated.addListener(schedule);
  browser.tabs.onUpdated.addListener((_id, change) => {
    if (change.url != null || change.title != null || change.favIconUrl != null) schedule();
  });
  browser.tabs.onRemoved.addListener(schedule);
  browser.tabs.onAttached.addListener(schedule);
  browser.tabs.onDetached.addListener(schedule);
}
