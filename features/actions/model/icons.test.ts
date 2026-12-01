import { describe, expect, it } from "vitest";
import {
  ACTION_ICONS,
  actionIconById,
  DEFAULT_ACTION_ICON_ID,
  isActionIconId,
  searchActionIcons,
} from "@/features/actions/model/icons";

describe("action icons", () => {
  it("keeps unique ids", () => {
    const ids = ACTION_ICONS.map((icon) => icon.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("falls back to the clock when the id is unknown", () => {
    expect(actionIconById("no-such-icon").id).toBe(DEFAULT_ACTION_ICON_ID);
    expect(isActionIconId("clock")).toBe(true);
    expect(isActionIconId("no-such-icon")).toBe(false);
  });

  it("matches every word against name, id and keywords", () => {
    expect(searchActionIcons("").map((icon) => icon.id)).toEqual(
      ACTION_ICONS.map((icon) => icon.id),
    );
    expect(searchActionIcons("clock").map((icon) => icon.id)).toContain("clock");
    expect(searchActionIcons("clock").map((icon) => icon.id)).toContain("alarm-clock");
    expect(searchActionIcons("wake morning").map((icon) => icon.id)).toEqual(["alarm-clock"]);
    expect(searchActionIcons("bug").map((icon) => icon.id)).toContain("bug");
    expect(searchActionIcons("pipeline").map((icon) => icon.id)).toContain("workflow");
    expect(searchActionIcons("merge request").map((icon) => icon.id)).toContain("git-pull-request");
    expect(searchActionIcons("nope")).toEqual([]);
  });
});
