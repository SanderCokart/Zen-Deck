import { useState } from "preact/hooks";
import { formatHumanDuration, formatTimerEndShort } from "@/features/timers/model/timer";
import { parseTodoPhrase, type TodoPhrase } from "@/features/todos/model/todo-phrase";
import { cn } from "@/shared/ui/cn";
import { Lcd } from "@/shared/ui/primitives/Lcd";
import { useTypingSound } from "@/shared/ui/sound/useTypingSound";

const PLACEHOLDER = "Add a todo… “call Sam in 20m”";
const MINUTE = 60_000;

/** "10 minutes · Mon 10:10 AM", rounded to the minute so it does not tick while typing. */
function timerHint(endAt: number): string {
  const remaining = Math.max(MINUTE, Math.round((endAt - Date.now()) / MINUTE) * MINUTE);
  return `${formatHumanDuration(remaining)} · ${formatTimerEndShort(endAt)}`;
}

/**
 * The field across from the NOW strip that adds a custom todo, styled as the
 * search bar so it reads as something to type in. Enter creates the todo at
 * once; a time in the sentence ("in 25 minutes", "tomorrow at 9am") becomes its
 * timer, previewed while typing. It grows with the text, like the strip.
 */
export function NewTodoField({
  onAdd,
  class: className,
}: {
  onAdd: (todo: TodoPhrase) => void;
  class?: string;
}) {
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const typing = useTypingSound();
  const phrase = draft.trim() === "" ? null : parseTodoPhrase(draft);

  return (
    // A label, so a click anywhere on the panel puts the caret in the field.
    <label
      class={cn("flex max-w-full min-w-0 shrink-0 cursor-text", className)}
      data-testid="zen-new-todo"
    >
      <Lcd class="flex min-w-0 flex-1 items-center gap-[var(--zen-space-3)] px-[var(--zen-space-3)] py-[var(--zen-space-3)]">
        {/* The accent label, as NOW is on the strip across from it. */}
        <span
          aria-hidden="true"
          class="text-zen-danger shrink-0 font-mono text-[length:var(--zen-text-xs)] leading-none font-semibold tracking-[0.16em] select-none"
        >
          TODO
        </span>
        <input
          type="text"
          aria-label="New todo"
          aria-invalid={invalid || undefined}
          placeholder={PLACEHOLDER}
          // Sized to its text like the NOW strip; the header row caps it.
          size={Math.max(PLACEHOLDER.length, draft.length + 1)}
          value={draft}
          class={cn(
            "zs-search-query min-w-0 border-0 bg-transparent text-inherit caret-[var(--zs-red)] outline-none placeholder:text-[var(--zs-lcd-dim)]",
            "p-0 font-[inherit] text-[length:var(--zen-text-lg)] leading-none",
          )}
          onInput={(event) => {
            setDraft(event.currentTarget.value);
            setInvalid(false);
          }}
          onKeyUp={typing.onKeyUp}
          onKeyDown={(event) => {
            typing.onKeyDown(event);
            if (event.key !== "Enter") return;
            event.preventDefault();
            // Read the field itself: Enter straight after typing must not see a stale draft.
            const text = event.currentTarget.value;
            if (text.trim() === "") return;
            const todo = parseTodoPhrase(text);
            if (todo === null) {
              setInvalid(true);
              return;
            }
            onAdd(todo);
            event.currentTarget.value = "";
            setDraft("");
          }}
        />
        {phrase?.endAt !== undefined && (
          <span
            class="text-zen-timer zs-digits shrink-0 font-mono text-[length:var(--zen-text-xs)] leading-none whitespace-nowrap"
            data-testid="zen-new-todo-timer"
          >
            ⏱ {timerHint(phrase.endAt)}
          </span>
        )}
      </Lcd>
    </label>
  );
}
