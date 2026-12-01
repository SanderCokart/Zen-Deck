import type { JSX, Ref } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { parseTodoNavigatorQuery } from "@/features/search/model/ranking";
import type { SearchEngineId } from "@/features/search/model/web-search";
import { SearchEnginePicker } from "@/features/search/ui/components/SearchEnginePicker";
import { SearchQueryHelp } from "@/features/search/ui/components/SearchQueryHelp";
import {
  applyTagCompletion,
  tagQueryCompletion,
  type TagQueryCompletion,
} from "@/features/tags/model/tag-query";
import { TAG_COLOR_SWATCH, type TagDefinition } from "@/features/tags/model/tags";
import { formatHumanDuration, formatTimerEndShort } from "@/features/timers/model/timer";
import { parseTodoPhrase } from "@/features/todos/model/todo-phrase";
import { cn } from "@/shared/ui/cn";
import { Lcd } from "@/shared/ui/primitives/Lcd";
import { useTypingSound } from "@/shared/ui/sound/useTypingSound";

const MINUTE = 60_000;

/** "10 minutes · Mon 10:10 AM", rounded to the minute so it does not tick while typing. */
function timerHint(endAt: number): string {
  const remaining = Math.max(MINUTE, Math.round((endAt - Date.now()) / MINUTE) * MINUTE);
  return `${formatHumanDuration(remaining)} · ${formatTimerEndShort(endAt)}`;
}

export interface SearchInputProps {
  inputRef: Ref<HTMLInputElement>;
  compact: boolean;
  initialValue?: string;
  /** Takes the input out of focus and input while a panel such as the timer form has the keyboard. */
  inert?: boolean;
  searchEngine: SearchEngineId;
  onSearchEngineChange: (engineId: SearchEngineId) => void;
  /** `@` in the prefix cheat-sheet. Left on when omitted. */
  todos?: boolean;
  /** `#` and `!` in the prefix cheat-sheet. Left on when omitted. */
  forge?: boolean;
  onQueryChange: (query: string) => void;
  onKeyDown: (event: JSX.TargetedKeyboardEvent<HTMLInputElement>) => void;
  /** When this changes, the field shows `initialValue` again. The deck stays mounted. */
  resetToken?: number;
  /** Puts `value` in the field (and reports it) each time `id` changes, e.g. from a tag chip. */
  valueRequest?: { value: string; id: number };
  /** The tags `tag:` completes from. Without them there is no tag dropdown. */
  tags?: readonly TagDefinition[];
}

/** At most this many tags in the `tag:` dropdown. */
const MAX_TAG_SUGGESTIONS = 8;

/**
 * Owns the displayed value so the caret can paint before the parent re-ranks
 * the result list. The query is flushed to the parent on the next frame, or
 * immediately when a key needs the latest value (Enter / arrows).
 */
export function SearchInput({
  inputRef,
  compact,
  initialValue = "",
  inert = false,
  searchEngine,
  onSearchEngineChange,
  todos,
  forge,
  onQueryChange,
  onKeyDown,
  resetToken,
  valueRequest,
  tags,
}: SearchInputProps) {
  const typing = useTypingSound();
  const [value, setValue] = useState(initialValue);
  const frameRef = useRef<number | undefined>(undefined);
  const queryRef = useRef(value);
  const resetSeen = useRef(resetToken);
  const requestSeen = useRef(valueRequest?.id);
  const [activeTag, setActiveTag] = useState(0);
  // Set once a name is picked, so Enter then searches; typing brings the list back.
  const [tagsDismissed, setTagsDismissed] = useState(false);

  useEffect(() => {
    if (resetToken === undefined || resetToken === resetSeen.current) return;
    resetSeen.current = resetToken;
    setValue(initialValue);
    queryRef.current = initialValue;
  }, [resetToken, initialValue]);

  useEffect(() => {
    if (valueRequest === undefined || valueRequest.id === requestSeen.current) return;
    requestSeen.current = valueRequest.id;
    setValue(valueRequest.value);
    setTagsDismissed(true);
    flushQuery(valueRequest.value);
  }, [valueRequest]);

  useEffect(() => {
    return () => {
      if (frameRef.current !== undefined) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  const flushQuery = (next: string) => {
    if (frameRef.current !== undefined) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = undefined;
    }
    if (queryRef.current === next) {
      return;
    }
    queryRef.current = next;
    onQueryChange(next);
  };

  const completion: TagQueryCompletion | null =
    tags === undefined || tagsDismissed || inert ? null : tagQueryCompletion(value, tags);
  const suggestions = completion?.suggestions.slice(0, MAX_TAG_SUGGESTIONS) ?? [];
  const tagListOpen = completion !== null && suggestions.length > 0;
  const activeIndex = Math.min(activeTag, Math.max(0, suggestions.length - 1));
  const todoQuery = todos ? parseTodoNavigatorQuery(value) : null;
  const todoDraft = todoQuery?.active ? parseTodoPhrase(todoQuery.filterQuery) : null;
  const placeholder = compact
    ? todoQuery?.active
      ? "Todos… Shift+Enter to add"
      : "Search…"
    : todoQuery?.active
      ? "Filter todos, Shift+Enter to add"
      : "Search tabs and spaces...";

  const pickTag = (tag: TagDefinition) => {
    if (completion === null) return;
    const next = applyTagCompletion(value, completion, tag);
    setValue(next);
    setTagsDismissed(true);
    setActiveTag(0);
    flushQuery(next);
  };

  return (
    <Lcd
      class={cn(
        "zs-search-lcd flex min-w-0 flex-1 items-center gap-[var(--zen-space-3)] px-[var(--zen-space-3)] py-[var(--zen-space-3)]",
        inert && "opacity-50",
      )}
    >
      <SearchEnginePicker
        engineId={searchEngine}
        onChange={onSearchEngineChange}
        disabled={inert}
      />
      <span
        aria-hidden="true"
        class="h-[1em] w-px shrink-0 self-center bg-[var(--zs-lcd-dim)] opacity-40"
      />
      {!compact && (
        <span aria-hidden="true" class="zs-label zs-label-red shrink-0 leading-none select-none">
          Search
        </span>
      )}
      <input
        ref={inputRef}
        data-testid="zen-search-input"
        type="text"
        placeholder={placeholder}
        inert={inert}
        class={cn(
          "zs-search-query min-w-0 flex-1 border-0 bg-transparent text-inherit caret-[var(--zs-red)] outline-none placeholder:text-[var(--zs-lcd-dim)]",
          "p-0 font-[inherit] text-[length:var(--zen-text-lg)] leading-none",
          compact && "w-full",
        )}
        value={value}
        role={tags === undefined ? undefined : "combobox"}
        aria-expanded={tags === undefined ? undefined : tagListOpen}
        aria-controls={tagListOpen ? "zen-tag-suggestions" : undefined}
        aria-activedescendant={tagListOpen ? `zen-tag-suggestion-${activeIndex}` : undefined}
        onInput={(event) => {
          const next = event.currentTarget.value;
          setValue(next);
          setTagsDismissed(false);
          setActiveTag(0);
          if (frameRef.current !== undefined) {
            cancelAnimationFrame(frameRef.current);
          }
          frameRef.current = requestAnimationFrame(() => {
            frameRef.current = undefined;
            flushQuery(next);
          });
        }}
        onKeyDown={(event) => {
          typing.onKeyDown(event);
          // While the tag list is open its keys stay with it, not the result list.
          if (tagListOpen) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setActiveTag((activeIndex + step + suggestions.length) % suggestions.length);
              return;
            }
            if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
              const tag = suggestions[activeIndex];
              if (tag !== undefined) {
                event.preventDefault();
                pickTag(tag);
                return;
              }
            }
          }
          if (
            event.key === "Enter" ||
            event.key === "Tab" ||
            event.key === "Escape" ||
            event.key.startsWith("Arrow")
          ) {
            flushQuery(event.currentTarget.value);
          }
          onKeyDown(event);
        }}
        onKeyUp={typing.onKeyUp}
      />
      {todoDraft?.endAt !== undefined && (
        <span
          class="zs-label shrink-0 whitespace-nowrap text-[length:var(--zen-text-sm)] text-[var(--zs-lcd-dim)]"
          data-testid="zen-search-todo-timer"
        >
          ⏱ {timerHint(todoDraft.endAt)}
        </span>
      )}
      <SearchQueryHelp todos={todos} forge={forge} tags={tags !== undefined} />
      {tagListOpen && (
        <ul
          id="zen-tag-suggestions"
          role="listbox"
          aria-label="Tags"
          class="zs-menu zs-hardware-menu zs-tag-suggestions"
          data-testid="zen-tag-suggestions"
        >
          {suggestions.map((tag, index) => (
            <li
              key={tag.id}
              id={`zen-tag-suggestion-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              class="zs-hardware-menu-item zs-tag-option"
              data-active={index === activeIndex || undefined}
              data-testid="zen-tag-suggestion"
              // Keep focus in the search field while picking.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveTag(index)}
              onClick={() => pickTag(tag)}
            >
              <span
                aria-hidden="true"
                class="zs-tag-swatch"
                style={{ "--zs-tag-color": TAG_COLOR_SWATCH[tag.color] }}
              />
              <span class="min-w-0 flex-1 truncate normal-case">{tag.name}</span>
            </li>
          ))}
        </ul>
      )}
    </Lcd>
  );
}
