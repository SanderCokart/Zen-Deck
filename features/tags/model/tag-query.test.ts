import { describe, expect, it } from "vitest";
import {
  addTagToQuery,
  parseTagQuery,
  resolveTagFilter,
  tabMatchesTagFilter,
  tagQueryCompletion,
  applyTagCompletion,
} from "@/features/tags/model/tag-query";
import type { TagDefinition } from "@/features/tags/model/tags";

const work: TagDefinition = { id: "w", name: "Work", color: "blue" };
const workshop: TagDefinition = { id: "ws", name: "Workshop", color: "green" };
const urgent: TagDefinition = { id: "u", name: "Urgent", color: "red" };
const myTag: TagDefinition = { id: "m", name: "My tag", color: "teal" };
const tags = [work, workshop, urgent, myTag];

describe("parseTagQuery", () => {
  it("takes tag: terms out of the query and keeps the rest", () => {
    expect(parseTagQuery("login tag:work -beta")).toEqual({
      rest: "login -beta",
      names: ["work"],
    });
  });

  it("reads a comma chain, any case of the prefix, and quoted names with spaces", () => {
    expect(parseTagQuery('TAG:work,"my tag", urgent')).toEqual({
      rest: "urgent",
      names: ["work", "my tag"],
    });
    expect(parseTagQuery("Tag:a tag:b").names).toEqual(["a", "b"]);
  });

  it("ignores an empty tag: while it is still being typed", () => {
    expect(parseTagQuery("tag:")).toEqual({ rest: "", names: [] });
    expect(parseTagQuery("tag:work,")).toEqual({ rest: "", names: ["work"] });
  });

  it("leaves words that only contain tag: alone", () => {
    expect(parseTagQuery("hashtag:x").names).toEqual([]);
  });
});

describe("resolveTagFilter", () => {
  it("is null when the query names no tag", () => {
    expect(resolveTagFilter(tags, [])).toBeNull();
  });

  it("matches a name exactly, ignoring case, before falling back to a prefix", () => {
    expect(resolveTagFilter(tags, ["WORK"])).toEqual([new Set(["w"])]);
    expect(resolveTagFilter(tags, ["wor"])).toEqual([new Set(["w", "ws"])]);
  });

  it("gives each chained name its own group, empty when it matches nothing", () => {
    expect(resolveTagFilter(tags, ["work", "urgent"])).toEqual([new Set(["w"]), new Set(["u"])]);
    expect(resolveTagFilter(tags, ["nope"])).toEqual([new Set()]);
  });
});

describe("tabMatchesTagFilter", () => {
  it("keeps a tab only when it has every chained tag", () => {
    const both = resolveTagFilter(tags, ["work", "urgent"])!;
    expect(tabMatchesTagFilter(["w", "u"], both)).toBe(true);
    expect(tabMatchesTagFilter(["u"], both)).toBe(false);
    expect(tabMatchesTagFilter(undefined, both)).toBe(false);
  });

  it("lets a typed prefix be met by any tag it matches", () => {
    const prefix = resolveTagFilter(tags, ["wor", "urgent"])!;
    expect(tabMatchesTagFilter(["ws", "u"], prefix)).toBe(true);
  });

  it("keeps nothing when a name matches no tag", () => {
    expect(tabMatchesTagFilter(["w"], resolveTagFilter(tags, ["work", "nope"])!)).toBe(false);
  });
});

describe("addTagToQuery", () => {
  it("adds a tag: term, or chains onto the one there", () => {
    expect(addTagToQuery("", "Work")).toBe("tag:Work");
    expect(addTagToQuery("login", "Work")).toBe("login tag:Work");
    expect(addTagToQuery("login tag:Work", "Urgent")).toBe("login tag:Work,Urgent");
  });

  it("does not add a tag twice, whatever its case, and quotes names with spaces", () => {
    expect(addTagToQuery("tag:work", "Work")).toBe("tag:work");
    expect(addTagToQuery("tag:work", "My tag")).toBe('tag:work,"My tag"');
  });
});

describe("tagQueryCompletion", () => {
  it("suggests tags for the name being typed after tag: or a comma", () => {
    expect(tagQueryCompletion("login tag:wo", tags)?.suggestions.map((t) => t.id)).toEqual([
      "w",
      "ws",
    ]);
    expect(tagQueryCompletion("tag:work,u", tags)?.suggestions.map((t) => t.id)).toEqual(["u"]);
  });

  it("lists every tag not yet chained right after tag: or a comma", () => {
    expect(tagQueryCompletion("tag:work,", tags)?.suggestions.map((t) => t.id)).toEqual([
      "ws",
      "u",
      "m",
    ]);
  });

  it("offers nothing outside a tag: term", () => {
    expect(tagQueryCompletion("login", tags)).toBeNull();
    expect(tagQueryCompletion("tag:work ", tags)).toBeNull();
  });

  it("puts the chosen name in place of the typed part", () => {
    const completion = tagQueryCompletion("login tag:work,my", tags)!;
    expect(applyTagCompletion("login tag:work,my", completion, myTag)).toBe(
      'login tag:work,"My tag"',
    );
    expect(applyTagCompletion("tag:ur", tagQueryCompletion("tag:ur", tags)!, urgent)).toBe(
      "tag:Urgent",
    );
  });
});
