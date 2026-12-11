/**
 * Run tasks for the same window one after another. A bulk close fires many
 * `tabs.onRemoved` at once; each would see "only pins left" and open its own
 * New Tab. Queued, the later ones see the first one's tab and do nothing.
 */
export function createWindowQueue() {
  const tails = new Map<number, Promise<unknown>>();
  return function run<T>(windowId: number, task: () => Promise<T>): Promise<T> {
    const previous = tails.get(windowId) ?? Promise.resolve();
    const next = previous.then(task, task);
    const tail = next.catch(() => {});
    tails.set(windowId, tail);
    void tail.then(() => {
      if (tails.get(windowId) === tail) tails.delete(windowId);
    });
    return next;
  };
}
