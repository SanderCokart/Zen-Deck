import { tabKey, type TabInfo, type TabKey } from "../../../shared/types";
import type { TagDefinition } from "./tags";

/** Forge labels take IDs of their own, so they never collide with a custom tag's. */
export const FORGE_LABEL_TAG_PREFIX = "forge-label:";

function labelTagId(name: string): string {
  return `${FORGE_LABEL_TAG_PREFIX}${name.toLowerCase()}`;
}

/**
 * What `tag:` searches and completes: the custom tags, then every GitHub/GitLab
 * label an open tab carries, each label name once (in any case). A label named
 * like a custom tag is still its own entry, so `tag:bug` finds both; the
 * completion list shows that name once. Undefined when neither is on, which
 * leaves `tag:` as ordinary text.
 */
export function searchableTags(options: {
  tabs: readonly TabInfo[];
  customTags: readonly TagDefinition[] | undefined;
  customTabTags: ReadonlyMap<TabKey, readonly string[]> | undefined;
  forgeLabels: boolean;
}): {
  tags: TagDefinition[] | undefined;
  tabTags: ReadonlyMap<TabKey, readonly string[]> | undefined;
} {
  const { tabs, customTags, customTabTags, forgeLabels } = options;
  if (!forgeLabels) {
    return { tags: customTags ? [...customTags] : undefined, tabTags: customTabTags };
  }

  const labelTags = new Map<string, TagDefinition>();
  const tabTags = new Map<TabKey, readonly string[]>(customTabTags ?? []);
  for (const tab of tabs) {
    const tabId = tabKey(tab);
    if (tabId === undefined || !tab.forgeLabels?.length) continue;
    const ids = tab.forgeLabels.map((label) => {
      const id = labelTagId(label.name);
      if (!labelTags.has(id)) labelTags.set(id, { id, name: label.name, color: "gray" });
      return id;
    });
    tabTags.set(tabId, [...(tabTags.get(tabId) ?? []), ...ids]);
  }
  return { tags: [...(customTags ?? []), ...labelTags.values()], tabTags };
}

/** One suggestion per name (in any case): a custom tag wins over a label named the same. */
export function uniqueTagNames(tags: readonly TagDefinition[]): TagDefinition[] {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const key = tag.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
