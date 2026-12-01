import { formatError, LOG_PREFIX } from "@/shared/log";
import { TAB_CONTEXT } from "@/shared/context-menus";
import {
  CUSTOM_TODOS_STORAGE_KEY,
  createCustomTodo,
  parseCustomTodos,
} from "@/features/todos/model/custom-todo";
import { parseTodoPhrase } from "@/features/todos/model/todo-phrase";
import type { TodoService } from "@/features/todos/background/todo-service";
import type { TodoStatus } from "@/shared/types";

/** Menu item ID to the status it sets. Marking a todo done removes it. */
const TODO_MENU_ACTIONS: Record<string, TodoStatus | "none"> = {
  "tab-todo-mark-todo": "todo",
  "tab-todo-mark-done": "none",
};

const ADD_FROM_SELECTION = "page-todo-from-selection";
const TODO_THIS_PAGE = "tab-todo-this-page";

async function appendCustomTodo(title: string): Promise<boolean> {
  const phrase = parseTodoPhrase(title);
  if (phrase === null) return false;
  const stored = await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY);
  const todos = parseCustomTodos(stored[CUSTOM_TODOS_STORAGE_KEY]);
  const todo = createCustomTodo(phrase.title, crypto.randomUUID(), Date.now());
  if (todo === null) return false;
  const added =
    phrase.endAt === undefined
      ? [...todos, todo]
      : [...todos, { ...todo, endAt: phrase.endAt, ...(phrase.repeat ? { repeat: phrase.repeat } : {}) }];
  await browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: added });
  return true;
}

/**
 * Adds the todo submenu to the tab context menu. Called from inside the shared
 * `removeAll` reset in `app/background/context-menus.ts`, so menus cannot wipe each other out.
 */
export function createTodoContextMenuItems(): void {
  browser.contextMenus.create({
    id: "tab-todo",
    title: "Todo",
    contexts: [TAB_CONTEXT],
  });
  for (const [id, title] of [
    ["tab-todo-mark-todo", "Mark as todo"],
    ["tab-todo-mark-done", "Mark as done"],
    [TODO_THIS_PAGE, "Todo this page"],
  ]) {
    browser.contextMenus.create({
      id,
      parentId: "tab-todo",
      title,
      contexts: [TAB_CONTEXT],
    });
  }
  browser.contextMenus.create({
    id: ADD_FROM_SELECTION,
    title: "Add todo from selection",
    contexts: ["selection"],
  });
}

/** Handles a todo menu click. Returns false when the click was for another menu. */
export function handleTodoContextMenuClick(
  info: { menuItemId: string | number; selectionText?: string },
  tab: { id?: number; title?: string; url?: string } | undefined,
  todoService: TodoService,
  onChanged: () => void,
): boolean {
  const menuItemId = String(info.menuItemId);
  if (menuItemId === ADD_FROM_SELECTION) {
    const text = info.selectionText?.trim() ?? "";
    void appendCustomTodo(text)
      .then((added) => {
        if (added) onChanged();
      })
      .catch((error) => {
        console.error(`${LOG_PREFIX} Could not add todo from selection:`, formatError(error));
      });
    return true;
  }
  if (menuItemId === TODO_THIS_PAGE) {
    const title = (tab?.title || "Untitled").trim();
    const url = (tab?.url || "").trim();
    const phrase = url === "" ? title : `${title} ${url}`;
    void appendCustomTodo(phrase)
      .then((added) => {
        if (added) onChanged();
      })
      .catch((error) => {
        console.error(`${LOG_PREFIX} Could not add todo from this page:`, formatError(error));
      });
    return true;
  }

  const status = TODO_MENU_ACTIONS[menuItemId];
  const tabId = tab?.id;
  if (!status || typeof tabId !== "number") {
    return false;
  }

  todoService
    .setTodo(tabId, status)
    .then(onChanged)
    .catch((error) => {
      console.error(`${LOG_PREFIX} Could not update todo from the tab menu:`, formatError(error));
    });
  return true;
}
