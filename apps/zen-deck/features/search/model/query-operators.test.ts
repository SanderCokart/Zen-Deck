import { describe, expect, it } from "vitest";
import {
  applyOperatorCompletion,
  filterTabsByOperators,
  operatorCompletion,
  parseQueryOperators,
  tabMatchesOperators,
} from "@/features/search/model/query-operators";
import type { TabInfo } from "@/shared/types";

function tab(id: number, extra: Partial<TabInfo> = {}): TabInfo {
  return {
    id,
    title: `Tab ${id}`,
    url: `https://example.com/${id}`,
    favIconUrl: "",
    windowId: 1,
    active: false,
    ...extra,
  };
}

const context = {
  todos: new Set([2]),
  timers: new Set([3]),
  statuses: new Map([[1, "red" as const]]),
};

describe("parseQueryOperators", () => {
  it("pulls operators out of the query", () => {
    const parsed = parseQueryOperators('status:red space:work in:"design" is:todo gitlab');
    expect(parsed.rest).toBe("gitlab");
    expect(parsed.operators).toEqual({
      status: "red",
      space: "work",
      folder: "design",
      is: ["todo"],
      timer: undefined,
    });
  });

  it("reads timer:on and a bare timer:", () => {
    expect(parseQueryOperators("timer:").operators.timer).toBe("on");
    expect(parseQueryOperators("timer:off").operators.timer).toBe("off");
  });
});

describe("tabMatchesOperators", () => {
  it("keeps a red todo in the named space", () => {
    const match = tab(1, { workspaceName: "Work", folderName: "Design" });
    expect(
      tabMatchesOperators(match, parseQueryOperators("status:red space:work").operators, context),
    ).toBe(true);
    expect(tabMatchesOperators(tab(4), parseQueryOperators("status:red").operators, context)).toBe(
      false,
    );
  });

  it("filters a list", () => {
    const tabs = [tab(1), tab(2), tab(3)];
    expect(
      filterTabsByOperators(tabs, parseQueryOperators("is:todo").operators, context).map(
        (item) => item.id,
      ),
    ).toEqual([2]);
  });
});

describe("operatorCompletion", () => {
  it("suggests status colors", () => {
    const completion = operatorCompletion("foo status:r");
    expect(completion?.suggestions).toEqual(["red"]);
    expect(applyOperatorCompletion("foo status:r", completion!, "red")).toBe("foo status:red");
  });

  it("does not keep the list open for a finished value", () => {
    expect(operatorCompletion("status:green")).toBeNull();
    expect(operatorCompletion(">close status:green")).toBeNull();
  });

  it("suggests folder and space names", () => {
    const names = { folders: ["Docs", "Design system"], spaces: ["Work"] };
    const folders = operatorCompletion(">open in:d", names);
    expect(folders?.suggestions).toEqual(["Docs", "Design system"]);
    expect(applyOperatorCompletion(">open in:d", folders!, "Design system")).toBe(
      '>open in:"Design system"',
    );
    expect(operatorCompletion(">open space:w", names)?.suggestions).toEqual(["Work"]);
  });
});
