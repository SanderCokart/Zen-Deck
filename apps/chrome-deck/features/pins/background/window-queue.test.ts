import { describe, expect, it } from "vitest";
import { createWindowQueue } from "./window-queue";

describe("createWindowQueue", () => {
  it("lets only the first of a burst create the New Tab", async () => {
    const run = createWindowQueue();
    const tabs: string[] = ["pin"];
    const ensure = () =>
      run(1, async () => {
        const snapshot = [...tabs];
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (snapshot.every((tab) => tab === "pin")) tabs.push("newtab");
      });
    await Promise.all([ensure(), ensure(), ensure(), ensure()]);
    expect(tabs).toEqual(["pin", "newtab"]);
  });

  it("keeps going after a task fails", async () => {
    const run = createWindowQueue();
    await expect(run(1, async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(run(1, async () => 2)).resolves.toBe(2);
  });
});
