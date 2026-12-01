import { describe, expect, it } from "vitest";
import {
  applyCommandCompletion,
  commandCompletion,
  commandNeedsConfirm,
  parseSearchCommand,
} from "@/features/search/model/search-command";

describe("parseSearchCommand", () => {
  it("reads a leading close with a filter", () => {
    expect(parseSearchCommand(">close gitlab")).toEqual({
      rest: "gitlab",
      command: { name: "close", arg: "" },
    });
    expect(parseSearchCommand(">close status:green")).toEqual({
      rest: "status:green",
      command: { name: "close", arg: "" },
    });
  });

  it("reads a leading timer argument", () => {
    expect(parseSearchCommand(">timer 20m")).toEqual({
      rest: "",
      command: { name: "timer", arg: "20m" },
    });
  });

  it("reads a trailing command", () => {
    expect(parseSearchCommand("status:red >close")).toEqual({
      rest: "status:red",
      command: { name: "close", arg: "" },
    });
  });

  it("leaves ordinary queries alone", () => {
    expect(parseSearchCommand("@chores")).toEqual({ rest: "@chores", command: null });
  });

  it("reads >dedupe", () => {
    expect(parseSearchCommand(">dedupe")).toEqual({
      rest: "",
      command: { name: "dedupe", arg: "" },
    });
  });
});

describe("commandCompletion", () => {
  it("suggests command names after >", () => {
    const completion = commandCompletion("foo >cl");
    expect(completion?.suggestions).toEqual(["close", "clear-todos"]);
    expect(applyCommandCompletion("foo >cl", completion!, "close")).toBe("foo >close");
  });
});

describe("commandNeedsConfirm", () => {
  it("asks before closing several tabs", () => {
    expect(commandNeedsConfirm("close", 1)).toBe(false);
    expect(commandNeedsConfirm("close", 2)).toBe(true);
    expect(commandNeedsConfirm("todo", 4)).toBe(false);
    expect(commandNeedsConfirm("dedupe", 1)).toBe(false);
    expect(commandNeedsConfirm("dedupe", 2)).toBe(true);
  });
});
