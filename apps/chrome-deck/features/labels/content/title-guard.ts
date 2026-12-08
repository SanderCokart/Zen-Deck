/**
 * Keeps a custom tab name on document.title. Chrome has no tab-title API, so
 * the strip follows the page; we write the name back whenever the page (or an
 * SPA) changes it. The name is per tab, not per URL.
 */
export type TitleWriter = (title: string) => void;

export function createTitleGuard() {
  let custom: string | undefined;
  let original: string | undefined;
  let ignoreNext = false;

  function writeTracked(write: TitleWriter, title: string) {
    ignoreNext = true;
    write(title);
  }

  return {
    setCustom(name: string | undefined, currentTitle: string, write: TitleWriter) {
      if (!name) {
        const restore = original;
        custom = undefined;
        original = undefined;
        if (restore != null && currentTitle !== restore) writeTracked(write, restore);
        return;
      }
      custom = name;
      if (currentTitle && currentTitle !== name) original = currentTitle;
      if (currentTitle !== name) writeTracked(write, name);
    },

    onDocumentTitle(incoming: string, write: TitleWriter) {
      if (ignoreNext && incoming === custom) {
        ignoreNext = false;
        return;
      }
      ignoreNext = false;
      if (!custom || incoming === custom) return;
      original = incoming;
      writeTracked(write, custom);
    },
  };
}
