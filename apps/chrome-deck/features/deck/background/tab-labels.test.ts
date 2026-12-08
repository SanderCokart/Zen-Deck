import { describe, expect, it } from "vitest";
import * as v from "valibot";
import {
  applyTabLabelInPage,
  createTabLabelStore,
  normalizeTabLabel,
  pageOverwroteTabLabel,
} from "./tab-labels";
import { createTabValues, type TabValueStorage } from "./tab-values";

function memoryStorage(): TabValueStorage {
  const data: Record<string, unknown> = {};
  return {
    async get(key) {
      return data[key];
    },
    async set(key, value) {
      data[key] = value;
    },
  };
}

const docs = { id: 4, url: "https://docs.example", title: "Docs" };

function labels() {
  return createTabLabelStore(
    createTabValues("labels", v.string(), {
      storage: memoryStorage(),
      lookupTab: async () => docs,
    }),
  );
}

describe("normalizeTabLabel", () => {
  it("collapses whitespace", () => {
    expect(normalizeTabLabel("  Docs   home  ")).toBe("Docs home");
  });
});

describe("createTabLabelStore", () => {
  it("stores a trimmed name under the live tab id", async () => {
    const store = labels();
    await store.set(4, "  Handbook  ");
    await expect(store.get([4])).resolves.toEqual([{ tabId: 4, value: "Handbook" }]);
  });

  it("forgets the name when the label is empty", async () => {
    const store = labels();
    await store.set(4, "Handbook");
    await expect(store.set(4, "   ")).resolves.toBeUndefined();
    await expect(store.get([4])).resolves.toEqual([]);
  });
});

describe("pageOverwroteTabLabel", () => {
  it("is true when the live title is not the stored name", () => {
    expect(pageOverwroteTabLabel("NU", "NU - Het laatste nieuws het eerst op NU.nl")).toBe(true);
  });

  it("is false for our own write and when nothing is stored", () => {
    expect(pageOverwroteTabLabel("NU", "NU")).toBe(false);
    expect(pageOverwroteTabLabel(undefined, "NU.nl")).toBe(false);
  });
});

describe("applyTabLabelInPage", () => {
  it("tells the content script the name", async () => {
    const sent: unknown[] = [];
    await applyTabLabelInPage(4, "Handbook", {
      sendToTab: async (_id, message) => {
        sent.push(message);
      },
    });
    expect(sent).toEqual([{ type: "chrome-deck:tab-label", name: "Handbook" }]);
  });

  it("sets document.title once if no content script is listening", async () => {
    const titles: string[] = [];
    await applyTabLabelInPage(4, "Handbook", {
      sendToTab: async () => {
        throw new Error("no receiver");
      },
      setDocumentTitle: async (_id, title) => {
        titles.push(title);
      },
    });
    expect(titles).toEqual(["Handbook"]);
  });
});
