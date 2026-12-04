import { describe, expect, it } from "vitest";
import {
  applyCommandCompletion,
  applyCommandOption,
  commandAcceptsFilterTerm,
  commandBlurb,
  commandCompletion,
  commandIgnoresEssentials,
  commandOptionCompletion,
  commandPaneTitle,
  commandReskinsTabPane,
  commandActionSummary,
  remainingCommandHint,
  parseCommandScope,
  parseSearchCommand,
  SEARCH_COMMAND_NAMES,
  splitCommandDest,
} from "@/features/search/model/search-command";

describe("parseSearchCommand", () => {
  it("reads a leading close with a filter", () => {
    expect(parseSearchCommand(">close gitlab")).toEqual({
      rest: "gitlab",
      command: { name: "close", arg: "gitlab", all: false },
    });
    expect(parseSearchCommand(">close status:green")).toEqual({
      rest: "status:green",
      command: { name: "close", arg: "status:green", all: false },
    });
  });

  it("reads a leading wildcard close", () => {
    expect(parseSearchCommand(">close *")).toEqual({
      rest: "",
      command: { name: "close", arg: "", all: true },
    });
    expect(parseSearchCommand(">close * status:green")).toEqual({
      rest: "status:green",
      command: { name: "close", arg: "status:green", all: true },
    });
  });

  it("rejects a second star", () => {
    expect(parseSearchCommand(">close * * gitlab").command).toMatchObject({
      name: "close",
      all: true,
      invalid: true,
    });
  });

  it("reads a leading timer argument", () => {
    expect(parseSearchCommand(">timer 20m")).toEqual({
      rest: "",
      command: { name: "timer", arg: "20m", all: false },
    });
    expect(parseSearchCommand(">timer * 20m")).toEqual({
      rest: "",
      command: { name: "timer", arg: "20m", all: true },
    });
  });

  it("reads a leading alarm with its whole phrase", () => {
    expect(parseSearchCommand(">alarm call Sam in 20m")).toEqual({
      rest: "",
      command: { name: "alarm", arg: "call Sam in 20m", all: false },
    });
  });

  it("reads group dest names after --", () => {
    expect(parseSearchCommand(">group * #123 #456 -- Work")).toEqual({
      rest: "#123 #456",
      command: { name: "group", arg: "#123 #456 -- Work", all: true },
    });
    expect(parseSearchCommand(">group * -- Work")).toEqual({
      rest: "",
      command: { name: "group", arg: "-- Work", all: true },
    });
  });

  it("keeps essentials out of open, close, delete, group, and space", () => {
    expect(commandIgnoresEssentials("open")).toBe(true);
    expect(commandIgnoresEssentials("close")).toBe(true);
    expect(commandIgnoresEssentials("delete")).toBe(true);
    expect(commandIgnoresEssentials("group")).toBe(true);
    expect(commandIgnoresEssentials("space")).toBe(true);
    expect(commandIgnoresEssentials("reload")).toBe(false);
  });

  it("titles the tab pane for close and group", () => {
    expect(commandReskinsTabPane("close")).toBe(true);
    expect(commandPaneTitle({ name: "close", arg: "", all: true })).toBe("To close");
    expect(commandPaneTitle({ name: "group", arg: "Google -- Google 2", all: true })).toBe(
      "To group · Google 2",
    );
    expect(commandPaneTitle({ name: "reload", arg: "", all: false })).toBeNull();
  });

  it("reads >delete", () => {
    expect(parseSearchCommand(">delete * gitlab")).toEqual({
      rest: "gitlab",
      command: { name: "delete", arg: "gitlab", all: true },
    });
  });

  it("keeps a dest name with spaces after --", () => {
    expect(parseSearchCommand(">group * Google -- google 2")).toEqual({
      rest: "Google",
      command: { name: "group", arg: "Google -- google 2", all: true },
    });
  });

  it("uses a dest without -- as the filter, so >group Google lists Google tabs", () => {
    expect(parseSearchCommand(">group Google")).toEqual({
      rest: "Google",
      command: { name: "group", arg: "Google", all: false },
    });
    expect(parseSearchCommand(">group * Google")).toEqual({
      rest: "Google",
      command: { name: "group", arg: "Google", all: true },
    });
  });

  it("reads a trailing command", () => {
    expect(parseSearchCommand("status:red >close")).toEqual({
      rest: "status:red",
      command: { name: "close", arg: "", all: false },
    });
    expect(parseSearchCommand("gitlab >close *")).toEqual({
      rest: "gitlab",
      command: { name: "close", arg: "", all: true },
    });
  });

  it("leaves ordinary queries alone", () => {
    expect(parseSearchCommand("@chores")).toEqual({ rest: "@chores", command: null });
  });

  it("reads >dedupe", () => {
    expect(parseSearchCommand(">dedupe")).toEqual({
      rest: "",
      command: { name: "dedupe", arg: "", all: false },
    });
  });
});

describe("parseCommandScope and splitCommandDest", () => {
  it("treats a glued star as ordinary text", () => {
    expect(parseCommandScope("*Work")).toEqual({ all: false, remainder: "*Work" });
  });

  it("splits a dest name from optional target terms", () => {
    expect(splitCommandDest("Work")).toEqual({ target: "", name: "Work" });
    expect(splitCommandDest("#123 -- Work")).toEqual({ target: "#123", name: "Work" });
    expect(splitCommandDest("Google -- google 2")).toEqual({
      target: "Google",
      name: "google 2",
    });
    expect(splitCommandDest("--")).toBeNull();
    expect(splitCommandDest("Google--google")).toEqual({
      target: "",
      name: "Google--google",
    });
  });
});

describe("commandAcceptsFilterTerm", () => {
  const accepts = (query: string) => {
    const { command } = parseSearchCommand(query);
    return command !== null && commandAcceptsFilterTerm(query, command);
  };

  it("takes filter terms after close, a star, and group before its --", () => {
    expect(accepts(">close tag:")).toBe(true);
    expect(accepts(">delete * tag:wo")).toBe(true);
    expect(accepts(">group tag:wo")).toBe(true);
    expect(accepts("gitlab >close tag:wo")).toBe(true);
  });

  it("refuses a destination, a time, or a phrase", () => {
    expect(accepts(">group * -- tag:wo")).toBe(false);
    expect(accepts(">timer tag:wo")).toBe(false);
    expect(accepts(">alarm tag:wo")).toBe(false);
    expect(accepts(">fold tag:wo")).toBe(false);
  });
});

describe("commandCompletion", () => {
  it("suggests command names after >", () => {
    const completion = commandCompletion("foo >cl");
    expect(completion?.suggestions).toEqual(["close", "clear-todos"]);
    expect(applyCommandCompletion("foo >cl", completion!, "close")).toBe("foo >close");
  });

  it("gives every command a one-line description", () => {
    for (const name of SEARCH_COMMAND_NAMES) {
      expect(commandBlurb(name).length).toBeGreaterThan(0);
    }
    expect(commandBlurb("close")).toBe("Unload the tab");
    expect(commandBlurb("delete")).toBe("Remove the tab");
    expect(commandBlurb("alarm")).toBe("Timer with no tab");
  });

  it("ghosts remaining placeholders as the command is typed", () => {
    expect(remainingCommandHint(">", "close")).toBe("close [*] [query] [, query]");
    expect(remainingCommandHint(">cl", "close")).toBe("ose [*] [query] [, query]");
    expect(remainingCommandHint(">close")).toBe(" [*] [query] [, query]");
    expect(remainingCommandHint(">close ")).toBe("[*] [query] [, query]");
    expect(remainingCommandHint(">close *")).toBe(" [query] [, query]");
    expect(remainingCommandHint(">close * gitlab")).toBe(" [, query]");
    expect(remainingCommandHint(">close * gitlab,")).toBe("[query]");
    expect(remainingCommandHint(">close * gitlab, docs")).toBe(" [, query]");
    expect(remainingCommandHint(">group * Google --")).toBe(" [dest]");
    expect(remainingCommandHint(">group * Google -- Work")).toBe("");
    expect(remainingCommandHint(">fold")).toBe("");
  });

  it("treats commas as extra query terms", () => {
    expect(parseSearchCommand(">close * gitlab, docs").rest).toBe("gitlab docs");
  });

  it("summarizes selected vs every-match close and delete", () => {
    expect(commandActionSummary(">close Google")).toBe(
      "This will close the selected tab that contains Google.",
    );
    expect(commandActionSummary(">close * Google")).toBe(
      "This will close every tab that contains Google.",
    );
    expect(commandActionSummary(">delete")).toBe("This will delete the selected tab.");
    expect(commandActionSummary(">delete *")).toBe("This will delete every matching tab.");
    expect(commandActionSummary(">group * Google -- Work")).toBe(
      "This will group every tab that contains Google into Work.",
    );
  });

  it("names excludes, folders and open-all in plain language", () => {
    expect(commandActionSummary(">open")).toBe("This will switch to the selected tab.");
    expect(commandActionSummary(">open *")).toBe("This will open every matching tab.");
    expect(commandActionSummary(">open * -google in:Repos")).toBe(
      "This will open every tab that does not contain google and is in the Repos folder.",
    );
    expect(commandActionSummary(">open * Google -beta")).toBe(
      "This will open every tab that contains Google and does not contain beta.",
    );
    expect(commandActionSummary(">open * Google, -docs")).toBe(
      "This will open every tab that contains Google and does not contain docs.",
    );
  });

  it("lists remaining command options, including folders", () => {
    const open = commandOptionCompletion(">open");
    expect(open?.suggestions.map((option) => option.label)).toEqual(
      expect.arrayContaining(["*", "-", "is:", "in:", "space:"]),
    );
    expect(open?.suggestions.find((option) => option.id === "exclude")?.hint).toBe(
      "exclude a word, or words with a comma",
    );
    expect(applyCommandOption(">open", open!, "*")).toBe(">open * ");
    expect(applyCommandOption(">open i", commandOptionCompletion(">open i")!, "is:")).toBe(
      ">open is:",
    );

    const group = commandOptionCompletion(">group ", { folders: ["Docs", "Work"] });
    expect(group?.suggestions.map((option) => option.label)).toEqual(
      expect.arrayContaining(["--", "Docs", "Work", "is:"]),
    );
    expect(applyCommandOption(">group ", group!, "Docs")).toBe(">group Docs");
    expect(
      commandOptionCompletion(">group -- D", { folders: ["Docs", "Work"] })?.suggestions.map(
        (option) => option.label,
      ),
    ).toEqual(["Docs"]);
  });

  const now = new Date(2026, 11, 2, 10, 0);

  it("teaches >alarm until it has a what and a when", () => {
    expect(commandActionSummary(">alarm", now)).toContain("stretch every 30m");
    expect(commandActionSummary(">alarm call Sam", now)).toBe(
      "Add when, e.g. “call Sam in 20m” or “call Sam every 30m”.",
    );
    expect(commandActionSummary(">alarm call Sam in 20m", now)).toMatch(
      /^This will create a tabless timer “call Sam”, in 20 minutes · /,
    );
  });

  it("names the repeat of a recurring alarm or timer", () => {
    expect(commandActionSummary(">alarm stretch every 30m", now)).toMatch(
      /^This will create a tabless timer “stretch”, every 30 minutes, first /,
    );
    expect(commandActionSummary(">timer every weekday at 9am", now)).toMatch(
      /^This will set a timer on the selected tab, every weekday at 9:00/,
    );
  });

  it("lists the ways to say when for >timer", () => {
    expect(commandActionSummary(">timer", now)).toContain("every weekday at 9am");
    expect(commandActionSummary(">timer soonish", now)).toMatch(/^“soonish” is not a time yet/);
  });

  it("shows what and when as the alarm placeholder", () => {
    expect(remainingCommandHint(">alarm ")).toBe("[what] [when]");
    expect(remainingCommandHint(">timer ")).toBe("[*] [when]");
  });
});
