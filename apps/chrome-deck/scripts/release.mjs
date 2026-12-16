import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Chrome Deck releases, adapted from Zen Deck's scripts/release.mjs.
// Differences: tags are `chrome-deck@X.Y.Z` (so Zen Deck's updater, which only
// trusts plain-semver tags with a -firefox.zip asset, skips them), the asset
// is the MV3 zip, and releases are prereleases by default (--full lifts
// that). A Chrome Deck release is never GitHub "Latest", full or not:
// Zen Deck installs on 5.6.0 or older read `releases/latest` for updates,
// and every Zen Deck version documents `releases/latest/download/
// zen-deck-mcp.mjs` as the MCP server download. Latest belongs to Zen Deck.

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const packagePath = path.join(rootDir, "package.json");
const builtManifest = path.join(rootDir, ".output", "chrome-mv3", "manifest.json");

let releaseStep = "preflight";
let currentTagName;
let versionCommitted = false;
let tagCreated = false;

function run(label, command, args, options = {}) {
  console.log("");
  console.log(`==> ${label}`);
  const result = spawnSync(command, args, {
    cwd: rootDir,
    encoding: "utf8",
    stdio: options.capture ? "pipe" : "inherit",
    // Windows needs a shell to resolve pnpm (.cmd shims cannot be spawned directly).
    shell: options.shell ?? process.platform === "win32",
  });
  if (result.status !== 0) {
    if (options.capture) {
      process.stderr.write(result.stderr || result.stdout || "");
    }
    throw new Error(`${label} failed.`);
  }
  return options.capture ? result.stdout.trim() : "";
}

function fail(message) {
  throw new Error(message);
}

function printUsage() {
  const output = [
    "Usage:",
    '  pnpm release patch --message "Release notes"',
    '  pnpm release minor --title "Deck, owned" --notes-file ./docs/releases/v1.1.0.md',
    "  pnpm release patch --generate-notes",
    "  pnpm release patch --dry-run",
    "",
    "Bump:",
    "  patch | bump | minor | major | x.y.z",
    "",
    "Release notes:",
    "  -m, --message <text>",
    "  --notes-file <path>",
    "  --generate-notes",
    "  --notes-since <tag>",
    "",
    "Title:",
    "  --title <text>  Required for minor and major (x.y.0). GitHub title becomes",
    "                  Chrome Deck x.y.0 - <text>. Patch releases stay chrome-deck@X.Y.Z.",
    "",
    "Options:",
    "  --full         Publish as a full release (still never GitHub Latest).",
    "                 Default is a prerelease.",
    "  --draft        GitHub draft release; publish it on GitHub after review",
    "  --dry-run",
    "",
  ].join("\n");

  console.error(output);
}

function parseArgs(args) {
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return { help: true };
  }

  const parsed = {
    bumpArg: undefined,
    message: undefined,
    notesFile: undefined,
    generateNotes: false,
    notesSince: undefined,
    title: undefined,
    full: false,
    draft: false,
    dryRun: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === "--message" || arg === "-m") {
      parsed.message = args[index + 1];
      if (!parsed.message || parsed.message.startsWith("-")) {
        fail(`${arg} requires a release notes string.`);
      }
      index += 1;
    } else if (arg === "--notes-file") {
      parsed.notesFile = args[index + 1];
      if (!parsed.notesFile || parsed.notesFile.startsWith("-")) {
        fail("--notes-file requires a path.");
      }
      index += 1;
    } else if (arg.startsWith("--message=")) {
      parsed.message = arg.slice("--message=".length);
    } else if (arg.startsWith("--notes-file=")) {
      parsed.notesFile = arg.slice("--notes-file=".length);
    } else if (arg === "--generate-notes") {
      parsed.generateNotes = true;
    } else if (arg === "--notes-since") {
      parsed.notesSince = args[index + 1];
      if (!parsed.notesSince || parsed.notesSince.startsWith("-")) {
        fail("--notes-since requires a tag.");
      }
      index += 1;
    } else if (arg.startsWith("--notes-since=")) {
      parsed.notesSince = arg.slice("--notes-since=".length);
    } else if (arg === "--title") {
      parsed.title = args[index + 1];
      if (!parsed.title || parsed.title.startsWith("-")) {
        fail("--title requires a release title string.");
      }
      index += 1;
    } else if (arg.startsWith("--title=")) {
      parsed.title = arg.slice("--title=".length);
    } else if (arg === "--full") {
      parsed.full = true;
    } else if (arg === "--draft") {
      parsed.draft = true;
    } else if (arg === "--dry-run") {
      parsed.dryRun = true;
    } else if (arg.startsWith("-")) {
      fail(`Unknown option: ${arg}`);
    } else if (!parsed.bumpArg) {
      parsed.bumpArg = arg;
    } else {
      fail(`Unexpected argument: ${arg}`);
    }
  }

  const notesSources = [parsed.message, parsed.notesFile, parsed.generateNotes].filter(Boolean);
  if (notesSources.length > 1) {
    fail("Use only one release notes source: --message, --notes-file, or --generate-notes.");
  }

  return parsed;
}

function parseBumpArg(arg = "patch") {
  if (arg === "patch" || arg === "bump") {
    return { kind: "patch" };
  }
  if (arg === "minor" || arg === "major") {
    return { kind: arg };
  }
  if (/^\d+\.\d+\.\d+$/.test(arg)) {
    return { kind: "exact", version: arg };
  }
  fail(`Invalid release bump: "${arg}"`);
}

function bumpVersion(current, bump) {
  if (bump.kind === "exact") {
    return bump.version;
  }

  const match = current.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    fail(`Cannot bump non-semver version: ${current}`);
  }

  let [major, minor, patch] = match.slice(1).map(Number);
  if (bump.kind === "major") {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (bump.kind === "minor") {
    minor += 1;
    patch = 0;
  } else {
    patch += 1;
  }

  return `${major}.${minor}.${patch}`;
}

function assertCleanWorkingTree() {
  const status = run("Checking git working tree", "git", ["status", "--porcelain"], {
    capture: true,
    shell: false,
  });
  if (status) {
    console.error(status);
    fail("Working tree must be clean before creating a release.");
  }
}

function assertTagDoesNotExist(tagName) {
  const result = spawnSync("git", ["rev-parse", "--verify", "--quiet", `refs/tags/${tagName}`], {
    cwd: rootDir,
    stdio: "ignore",
    shell: false,
  });
  if (result.status === 0) {
    fail(`Tag ${tagName} already exists.`);
  }
}

function assertGitHubCli() {
  run("Checking GitHub CLI", "gh", ["--version"], { capture: true });
  run("Checking GitHub authentication", "gh", ["auth", "status"], { capture: true });
}

function resolveNotesFile(notesFile) {
  if (!notesFile) {
    return undefined;
  }

  const resolved = path.resolve(rootDir, notesFile);
  if (!fs.existsSync(resolved)) {
    fail(`Release notes file does not exist: ${notesFile}`);
  }
  return resolved;
}

/** Newest `chrome-deck@*` tag, so generated notes cover only Chrome Deck releases. */
function latestChromeTag() {
  try {
    const output = run("Finding latest Chrome Deck tag", "git", [
      "tag",
      "--list",
      "chrome-deck@*",
      "--sort=-v:refname",
    ], { capture: true, shell: false });
    return output.split("\n")[0]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function generatedNotes(sinceTag, tagName) {
  const range = sinceTag ? `${sinceTag}..HEAD` : "HEAD";
  const output = run("Generating release notes", "git", ["log", range, "--pretty=format:%s"], {
    capture: true,
    shell: false,
  });
  const commits = output
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith("Release "))
    .filter((line) => !line.startsWith("Merge branch "));

  if (commits.length === 0) {
    fail(`No commits found to generate release notes for ${tagName}.`);
  }

  return [
    "## Changes",
    "",
    ...commits.map((line) => `- ${line.replace(/^[a-z]+(?:\([^)]+\))?!?:\s*/i, "")}`),
  ].join("\n");
}

function resolveReleaseNotes(args, tagName) {
  if (args.notesFile) {
    return { type: "file", value: resolveNotesFile(args.notesFile) };
  }
  if (args.message) {
    return { type: "message", value: args.message };
  }

  const sinceTag = args.notesSince || latestChromeTag();
  if (!sinceTag) {
    fail(
      "No chrome-deck@* tag exists yet, so there is no range to generate notes from. " +
        "Pass --notes-file (see docs/releases/) or --notes-since <ref>.",
    );
  }
  return { type: "message", value: generatedNotes(sinceTag, tagName), sinceTag };
}

function findZipArtifact() {
  const outputDir = path.join(rootDir, ".output");
  if (!fs.existsSync(outputDir)) {
    return undefined;
  }

  const zipFiles = [];
  const pendingDirs = [outputDir];

  while (pendingDirs.length > 0) {
    const currentDir = pendingDirs.pop();
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const entryPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        pendingDirs.push(entryPath);
      } else if (entry.isFile() && entry.name.endsWith(".zip")) {
        zipFiles.push(entryPath);
      }
    }
  }

  return zipFiles
    .map((file) => ({ file, mtimeMs: fs.statSync(file).mtimeMs }))
    .sort((left, right) => right.mtimeMs - left.mtimeMs)[0]?.file;
}

/** Minor and major land on x.y.0. Those get a named GitHub title. Patches do not. */
function needsNamedTitle(version) {
  return version.endsWith(".0");
}

function releaseTitle(newVersion, title) {
  const tagName = `chrome-deck@${newVersion}`;
  if (title) {
    return `Chrome Deck ${newVersion} — ${title}`;
  }
  return tagName;
}

function printDryRun({ oldVersion, newVersion, tagName, full, draft, title, notes }) {
  console.log("");
  console.log("Dry run only. No files, commits, tags, pushes, or releases were created.");
  console.log(`Version: ${oldVersion} -> ${newVersion}`);
  console.log(`Tag: ${tagName}`);
  console.log(`Title: ${releaseTitle(newVersion, title)}`);
  console.log(`GitHub prerelease: ${full ? "no" : "yes"}`);
  console.log(`GitHub draft: ${draft ? "yes" : "no"}`);
  console.log("Assets: chrome-deck-<version>-chrome.zip (from .output), chrome-deck-mcp.mjs");
  if (notes.sinceTag) {
    console.log(`Generated notes since: ${notes.sinceTag}`);
  }
  console.log("");
  console.log("Release notes:");
  console.log(notes.type === "file" ? fs.readFileSync(notes.value, "utf8").trim() : notes.value);
}

function printRecovery(error) {
  console.error("");
  console.error(`Release failed during ${releaseStep}: ${error.message}`);
  console.error("");
  console.error("Recovery:");
  if (!versionCommitted) {
    console.error("  git checkout -- package.json");
  }
  if (tagCreated && currentTagName) {
    console.error(`  git tag -d ${currentTagName}`);
  }
  if (versionCommitted) {
    console.error("  Inspect the release commit before retrying:");
    console.error("  git log --oneline -3");
  }
  console.error("  After cleanup, rerun the release command from a clean working tree.");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    return;
  }

  const bump = parseBumpArg(args.bumpArg);
  const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  const oldVersion = pkg.version;
  const newVersion = bumpVersion(oldVersion, bump);
  const tagName = `chrome-deck@${newVersion}`;
  currentTagName = tagName;
  const notes = resolveReleaseNotes(args, tagName);
  if (needsNamedTitle(newVersion) && !args.title) {
    fail(
      `Minor and major releases need --title (for example --title "Deck, owned").`,
    );
  }
  if (args.title && !needsNamedTitle(newVersion)) {
    fail("--title is only for minor and major releases (x.y.0).");
  }

  console.log(`Release: chrome-deck@${oldVersion} -> ${tagName}`);

  if (args.dryRun) {
    printDryRun({
      oldVersion,
      newVersion,
      tagName,
      full: args.full,
      draft: args.draft,
      title: args.title,
      notes,
    });
    return;
  }

  releaseStep = "preflight";
  assertCleanWorkingTree();
  assertTagDoesNotExist(tagName);
  assertGitHubCli();

  releaseStep = "version bump";
  run("Bumping package version", "pnpm", ["version", newVersion, "--no-git-tag-version"]);
  releaseStep = "build";
  run("Building extension", "pnpm", ["run", "build"]);
  releaseStep = "zip";
  run("Creating extension zip", "pnpm", ["run", "zip"]);

  const manifest = JSON.parse(fs.readFileSync(builtManifest, "utf8"));
  if (manifest.version !== newVersion || manifest.name !== "Chrome Deck") {
    fail(
      `Built manifest is ${manifest.name} ${manifest.version}, expected Chrome Deck ${newVersion}.`,
    );
  }

  const zipArtifact = findZipArtifact();
  if (!zipArtifact) {
    fail("No zip artifact was found in .output after pnpm zip.");
  }

  releaseStep = "MCP server build";
  run("Bundling MCP server", "pnpm", ["--filter", "chrome-mcp", "build"]);
  const mcpArtifact = path.join(rootDir, "..", "chrome-mcp", "dist", "chrome-deck-mcp.mjs");
  if (!fs.existsSync(mcpArtifact)) {
    fail(`No MCP server bundle was found at ${path.relative(rootDir, mcpArtifact)}.`);
  }

  releaseStep = "release commit";
  run("Staging version files", "git", ["add", packagePath], { shell: false });
  run("Committing version bump", "git", ["commit", "-m", `Release ${tagName}`], { shell: false });
  versionCommitted = true;

  releaseStep = "tag";
  run("Tagging release commit", "git", ["tag", "-a", tagName, "-m", `Release ${tagName}`], {
    shell: false,
  });
  tagCreated = true;

  releaseStep = "push";
  run("Pushing release commit", "git", ["push", "origin", "HEAD"], { shell: false });
  run("Pushing release tag", "git", ["push", "origin", tagName], { shell: false });

  const releaseArgs = [
    "release",
    "create",
    tagName,
    zipArtifact,
    mcpArtifact,
    "--title",
    releaseTitle(newVersion, args.title),
    "--verify-tag",
  ];
  // Never Latest (see the header); a full release only drops the prerelease flag.
  releaseArgs.push("--latest=false");
  if (!args.full) {
    releaseArgs.push("--prerelease");
  }
  if (args.draft) {
    releaseArgs.push("--draft");
  }
  if (notes.type === "file") {
    releaseArgs.push("--notes-file", notes.value);
  } else {
    releaseArgs.push("--notes", notes.value);
  }

  releaseStep = "GitHub release";
  run("Creating GitHub release", "gh", releaseArgs);

  console.log("");
  console.log(
    `Release ${tagName} created with ${path.relative(rootDir, zipArtifact)} attached.`,
  );
}

try {
  main();
} catch (error) {
  if (error.message.startsWith("Invalid") || error.message.includes("requires")) {
    console.error(`Error: ${error.message}`);
    console.error("");
    printUsage();
  } else {
    printRecovery(error);
  }
  process.exit(1);
}
