import { useEffect, useRef, useState } from "preact/hooks";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";
import { cn } from "@browser-deck/ui/cn";
import {
  clearButtonClass,
  primaryButtonClass,
} from "@browser-deck/deck/features/search/ui/lib/styles";
import { loadEmoji, searchEmoji, type EmojiEntry } from "../model/emoji";

/**
 * Picks a space's icon: a search over Unicode's emoji names, a grid of
 * results, Enter takes the first. A typed or pasted emoji is offered as-is.
 * "No icon" goes back to the plain dot.
 */
export function EmojiPicker({
  title,
  hasIcon,
  onPick,
  onCancel,
}: {
  title: string;
  hasIcon: boolean;
  onPick: (icon: string) => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<EmojiEntry[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    inputRef.current?.focus();
    let live = true;
    void loadEmoji()
      .then((loaded) => {
        if (live) setEntries(loaded);
      })
      .catch(() => {
        if (live) setEntries([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const results = entries ? searchEmoji(entries, query, 96) : [];

  return (
    <Dialog
      title={title}
      onSubmit={(event) => {
        event.preventDefault();
        if (results[0]) onPick(results[0]);
      }}
      actions={
        <>
          {hasIcon && (
            <button
              type="button"
              class={cn(clearButtonClass, "text-[length:var(--zen-text-md)]")}
              data-testid="cd-emoji-clear"
              onClick={() => onPick("")}
            >
              No icon
            </button>
          )}
          <button
            type="button"
            class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}
            onClick={onCancel}
          >
            Cancel
          </button>
        </>
      }
    >
      <input
        ref={inputRef}
        class="zs-dialog-field w-full"
        placeholder="Search emoji, or paste one"
        aria-label="Search emoji"
        data-testid="cd-emoji-search"
        value={query}
        onInput={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          }
        }}
      />
      <div class="cd-emoji-grid" role="listbox" aria-label="Emoji">
        {entries === null ? (
          <p class="cd-emoji-empty">Loading…</p>
        ) : results.length === 0 ? (
          <p class="cd-emoji-empty">No emoji found.</p>
        ) : (
          results.map((emoji) => (
            <button
              key={emoji}
              type="button"
              class="cd-emoji"
              role="option"
              aria-selected={false}
              data-testid="cd-emoji"
              onClick={() => onPick(emoji)}
            >
              {emoji}
            </button>
          ))
        )}
      </div>
    </Dialog>
  );
}
