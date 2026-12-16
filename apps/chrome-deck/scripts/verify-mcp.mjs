// End-to-end check of chrome-mcp: builds Chrome Deck and the MCP server,
// loads the extension unpacked in Chromium (Playwright), spawns the real
// server over stdio, pairs it with a settings token, then drives
// representative chrome_* tools over JSON-RPC and asserts on Deck state.
//
//   pnpm verify:mcp                  (builds first, then verifies)
//   VERIFY_HEADED=1 pnpm verify:mcp   (show the browser window)
//
// Exits non-zero if any check fails. The browser profile is a temp dir
// that is deleted afterwards (set VERIFY_KEEP_PROFILE=1 to keep it).

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mcpDir = path.join(appDir, "..", "chrome-mcp");
const extensionPath = path.join(appDir, ".output", "chrome-mv3");
const TOKEN = "verify-token";

if (!process.env.VERIFY_SKIP_BUILD) {
  console.log("Building Chrome Deck and chrome-mcp…");
  const ext = spawnSync("pnpm build", { cwd: appDir, shell: true, stdio: "inherit" });
  if (ext.status !== 0) process.exit(ext.status ?? 1);
  const mcp = spawnSync("node scripts/build.mjs", { cwd: mcpDir, shell: true, stdio: "inherit" });
  if (mcp.status !== 0) process.exit(mcp.status ?? 1);
}
if (!existsSync(path.join(extensionPath, "manifest.json"))) {
  console.error(`No build at ${extensionPath} — run pnpm build first.`);
  process.exit(1);
}
if (!existsSync(path.join(mcpDir, "dist", "chrome-deck-mcp.mjs"))) {
  console.error("No MCP bundle — run pnpm --filter chrome-mcp build first.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
const failures = [];
let checkCount = 0;

async function until(fn, label, timeout = 20_000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

async function check(name, fn) {
  checkCount += 1;
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${error instanceof Error ? error.message : String(error)}`);
  }
}

// --- MCP stdio client -----------------------------------------------------

const server = spawn("node", [path.join(mcpDir, "dist", "chrome-deck-mcp.mjs")], {
  env: { ...process.env, CHROME_BRIDGE_TOKEN: TOKEN },
  stdio: ["pipe", "pipe", "pipe"],
});
let serverLog = "";
server.stderr.on("data", (chunk) => {
  serverLog += chunk.toString();
});
let rpcBuffer = "";
const pending = new Map();
let nextId = 1;
server.stdout.on("data", (chunk) => {
  rpcBuffer += chunk.toString();
  let newline;
  while ((newline = rpcBuffer.indexOf("\n")) >= 0) {
    const line = rpcBuffer.slice(0, newline).trim();
    rpcBuffer = rpcBuffer.slice(newline + 1);
    if (!line) continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      continue;
    }
    if (message.id != null && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      globalThis.clearTimeout(entry.timer);
      entry.resolve(message);
    }
  }
});

function rpc(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      pending.delete(id);
      reject(new Error(`MCP ${method} timed out. Server log:\n${serverLog}`));
    }, 20_000);
    pending.set(id, { resolve, reject, timer });
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

function notify(method, params) {
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
}

async function callTool(name, args = {}) {
  const response = await rpc("tools/call", { name, arguments: args });
  if (response.error) {
    throw new Error(`${name} JSON-RPC error: ${response.error.message ?? JSON.stringify(response.error)}`);
  }
  const result = response.result;
  const text = result?.content?.[0]?.text;
  if (result?.isError) {
    throw new Error(`${name} failed: ${text}`);
  }
  return text ? JSON.parse(text) : result;
}

// --- Browser ----------------------------------------------------------------

const userDataDir = mkdtempSync(path.join(tmpdir(), "chrome-deck-verify-mcp-"));
let context;

try {
  const headed = process.env.VERIFY_HEADED === "1";
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: !headed,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });
  let worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: 20_000 }));
  const extensionId = new URL(worker.url()).hostname;
  console.log(`Extension ${extensionId} loaded (headed=${headed})`);

  const surfaceUrl = `chrome-extension://${extensionId}/popup.html?overlay`;
  const surface = await context.newPage();
  await surface.goto(surfaceUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const send = (message) =>
    surface.evaluate(async (msg) => globalThis.chrome.runtime.sendMessage(msg), message);
  const snapshot = () => send({ type: "getSnapshot" });

  await surface.evaluate(async (token) =>
    globalThis.chrome.storage.local.set({
      complexitySetupDone: true,
      displaySettings: { forgeTree: true, detectForgeIssues: true },
      mcpBridgeToken: token,
      tagDefinitions: [{ id: "bug", name: "Bug", color: "red" }],
    }), TOKEN);
  await surface.reload({ waitUntil: "domcontentloaded" });
  await surface.locator("[data-testid='zen-search-input']").waitFor({ timeout: 20_000 });
  await surface.locator("[data-testid='zen-search-item']").first().waitFor({ timeout: 20_000 });

  const seeds = [
    { url: "https://example.com/", name: "Alpha main" },
    { url: "https://www.iana.org/", name: "Gamma pin" },
    { url: "https://github.com/acme/app/issues/4", name: "Issue four" },
  ];
  for (const seed of seeds) {
    const page = await context.newPage();
    await page.goto(seed.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  }
  const live = await until(async () => {
    const snap = await snapshot();
    const wanted = seeds.map((seed) => seed.url);
    const found = wanted.map((url) => snap.tabs.filter((tab) => tab.url === url && tab.domId));
    return found.every((list) => list.length > 0) ? snap.tabs : null;
  }, "seed tabs to be adopted");
  const byUrl = (url) => live.filter((tab) => tab.url === url && tab.domId);
  const alpha = byUrl("https://example.com/")[0];
  const gamma = byUrl("https://www.iana.org/")[0];
  const issueFour = byUrl("https://github.com/acme/app/issues/4")[0];
  for (const [tab, name] of [
    [alpha, "Alpha main"],
    [gamma, "Gamma pin"],
    [issueFour, "Issue four"],
  ]) {
    await send({ type: "renameDeckTab", deckTabId: tab.domId, name });
  }
  await send({ type: "setDeckTabsPinned", ids: [gamma.domId], pinned: true });
  await send({ type: "sleepTabs", tabIds: [], deckTabIds: [gamma.domId] });
  await until(async () => {
    const snap = await snapshot();
    const row = snap.tabs.find((tab) => tab.domId === gamma.domId);
    return row && row.loaded === false ? true : null;
  }, "Gamma to unload");
  console.log(`Seeded: Alpha live, Gamma pinned+unloaded, Issue four live (${worker.url()})`);
  worker = context.serviceWorkers()[0] ?? worker;

  // --- MCP handshake -------------------------------------------------------
  let toolNames = [];
  await check("MCP initialize handshake", async () => {
    const response = await rpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "verify-mcp", version: "0" },
    });
    if (response.error || response.result?.serverInfo?.name !== "chrome-deck") {
      throw new Error(`unexpected initialize response: ${JSON.stringify(response.result ?? response.error)}`);
    }
    notify("notifications/initialized", {});
    const listed = await rpc("tools/list", {});
    toolNames = (listed.result?.tools ?? []).map((tool) => tool.name);
    for (const expected of ["chrome_status", "chrome_list_tabs", "chrome_apply_patch", "chrome_detect_forge_tabs", "chrome_set_timer"]) {
      if (!toolNames.includes(expected)) {
        throw new Error(`tools/list is missing ${expected} (got ${toolNames.length} tools)`);
      }
    }
    console.log(`     ${toolNames.length} tools: ${toolNames.join(", ")}`);
  });

  await check("chrome_status shows the extension connected", async () => {
    const status = await until(async () => {
      const value = await callTool("chrome_status");
      return value?.connected === true ? value : null;
    }, "extension to dial in", 30_000);
    if (status.bridge !== "listening") {
      throw new Error(`unexpected bridge state: ${JSON.stringify(status)}`);
    }
  });

  let listedAlphaColor;
  await check("chrome_list_tabs finds the seeded Deck tabs", async () => {
    const view = await callTool("chrome_list_tabs", { fields: "full", groupBy: "none" });
    const deckIds = (view.tabs ?? []).map((tab) => tab.deckId);
    for (const expected of [alpha.domId, gamma.domId, issueFour.domId]) {
      if (!deckIds.includes(expected)) {
        throw new Error(`deckId ${expected} missing from ${JSON.stringify(deckIds)}`);
      }
    }
    const gammaRow = view.tabs.find((tab) => tab.deckId === gamma.domId);
    if (gammaRow.loaded !== false) {
      throw new Error(`Gamma should be unloaded: ${JSON.stringify(gammaRow)}`);
    }
  });

  await check("chrome_set_color round-trips through Deck state", async () => {
    await callTool("chrome_set_color", { deckTabIds: [alpha.domId], color: "green" });
    const view = await callTool("chrome_list_tabs", { fields: "full", groupBy: "none" });
    listedAlphaColor = view.tabs.find((tab) => tab.deckId === alpha.domId)?.color;
    if (listedAlphaColor !== "green") {
      throw new Error(`Alpha color is ${listedAlphaColor}, expected green`);
    }
  });

  await check("chrome_set_timer works on an unloaded tab", async () => {
    await callTool("chrome_set_timer", { deckTabIds: [gamma.domId], when: "25m" });
    const timers = await until(async () => {
      const list = await callTool("chrome_list_timers");
      return Array.isArray(list) && list.some((timer) => timer.deckId === gamma.domId) ? list : null;
    }, "Gamma timer in chrome_list_timers");
    void timers;
  });

  await check("chrome_activate_tab loads and focuses the unloaded pin", async () => {
    await callTool("chrome_activate_tab", { deckTabId: gamma.domId });
    await until(async () => {
      const view = await callTool("chrome_list_tabs", { fields: "full", groupBy: "none" });
      const row = view.tabs.find((tab) => tab.deckId === gamma.domId);
      return row?.active === true && row.loaded === true ? true : null;
    }, "Gamma active and loaded");
  });

  await check("chrome_detect_forge_tabs dry-run labels the GitHub issue", async () => {
    // Activate reloads Gamma; the forge tab is still loaded from seeding.
    const detected = await callTool("chrome_detect_forge_tabs", { dryRun: true });
    const entry = Array.isArray(detected) ? detected.find((row) => row.deckId === issueFour.domId) : undefined;
    if (!entry || entry.platform !== "github" || !String(entry.label).includes("#4")) {
      throw new Error(`unexpected detection result: ${JSON.stringify(detected)}`);
    }
  });

  await check("chrome_apply_patch dry-run plans without executing", async () => {
    const planned = await callTool("chrome_apply_patch", {
      dryRun: true,
      nodes: [
        {
          type: "space",
          name: "DryRunSpace",
          children: [{ type: "tab", name: "NewTab", url: "https://example.com/new" }],
        },
      ],
    });
    if (planned?.dryRun !== true || !planned.results?.every((r) => r.status === "created")) {
      throw new Error(`unexpected plan: ${JSON.stringify(planned)}`);
    }
    const view = await callTool("chrome_list_tabs", { fields: "counts" });
    if ((view.tabsBySpace ?? []).some((space) => space.spaceName === "DryRunSpace")) {
      throw new Error("dry-run space leaked into Deck state");
    }
  });

  await check("chrome custom todos add, list and delete", async () => {
    const created = await callTool("chrome_add_custom_todo", { title: "Call Sam", when: "20m" });
    if (!created?.id || !created?.endAt) {
      throw new Error(`unexpected created todo: ${JSON.stringify(created)}`);
    }
    const listed = await callTool("chrome_list_custom_todos");
    if (!Array.isArray(listed) || !listed.some((todo) => todo.id === created.id)) {
      throw new Error(`created todo missing from list: ${JSON.stringify(listed)}`);
    }
    await callTool("chrome_delete_custom_todo", { ids: [created.id] });
    const after = await callTool("chrome_list_custom_todos");
    if (Array.isArray(after) && after.some((todo) => todo.id === created.id)) {
      throw new Error("todo still listed after delete");
    }
  });

  await check("chrome_set_todo marks and clears", async () => {
    await callTool("chrome_set_todo", { deckTabIds: [alpha.domId], status: "todo" });
    const marked = await callTool("chrome_list_todos");
    if (!Array.isArray(marked) || !marked.some((todo) => todo.deckId === alpha.domId)) {
      throw new Error(`Alpha todo missing: ${JSON.stringify(marked)}`);
    }
    await callTool("chrome_set_todo", { deckTabIds: [alpha.domId], status: "done" });
  });
} catch (error) {
  failures.push("setup");
  console.log(`FAIL setup\n     ${error instanceof Error ? error.message : String(error)}`);
  if (serverLog) console.log(`--- server log ---\n${serverLog}`);
} finally {
  server.kill("SIGTERM");
  if (context) await context.close().catch(() => undefined);
  if (process.env.VERIFY_KEEP_PROFILE) {
    console.log(`Kept profile at ${userDataDir}`);
  } else {
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

console.log(`\n${checkCount - failures.length}/${checkCount} MCP checks passed`);
if (failures.length > 0) {
  console.log(`Failed: ${failures.join(", ")}`);
  process.exit(1);
}
