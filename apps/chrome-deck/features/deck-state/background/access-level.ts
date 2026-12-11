/**
 * Chrome exposes `storage.local` and `storage.sync` to content scripts by
 * default. Deck's overlay content script runs inside every page it is
 * injected into, and Deck's state lists every tab you keep. Only extension
 * pages (the overlay iframe, side panel, New Tab, settings) and the worker
 * need storage, so limit both areas to them. `storage.session` already is.
 */
export async function restrictStorageToTrustedContexts(
  areas: { setAccessLevel?: (options: { accessLevel: "TRUSTED_CONTEXTS" }) => Promise<void> }[] = [
    browser.storage.local,
    browser.storage.sync,
  ],
): Promise<void> {
  await Promise.all(
    areas.map((area) =>
      area.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }).catch((error: unknown) => {
        console.warn("[chrome-deck] could not restrict storage access", error);
      }),
    ),
  );
}
