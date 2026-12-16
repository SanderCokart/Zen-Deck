#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CHROME_BRIDGE_PORT } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import { ChromeBridge } from "./bridge-server";
import { registerChromeTools } from "./tools";

// Replaced with the package version by scripts/build.mjs.
declare const __CHROME_MCP_VERSION__: string;
const VERSION = typeof __CHROME_MCP_VERSION__ === "string" ? __CHROME_MCP_VERSION__ : "dev";

if (process.argv.includes("--version")) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

// stdout carries the MCP protocol, so every log line goes to stderr.
function log(message: string): void {
  process.stderr.write(`[chrome-deck-mcp] ${message}\n`);
}

const token = process.env.CHROME_BRIDGE_TOKEN?.trim();
if (!token) {
  log('CHROME_BRIDGE_TOKEN is not set. Copy it from "AI agents (MCP)" in Chrome Deck\'s settings.');
  process.exit(1);
}

const port = Number(process.env.CHROME_BRIDGE_PORT) || CHROME_BRIDGE_PORT;
const bridge = new ChromeBridge({ token, port, version: VERSION, log });

// When the port is taken this keeps serving, so tools can say who holds it,
// and keeps retrying so it takes over once the other server exits.
await bridge.start();

const server = new McpServer({ name: "chrome-deck", version: VERSION });
registerChromeTools(server, bridge);
await server.connect(new StdioServerTransport());
log(`MCP server ${VERSION} ready`);

// The listening socket would keep this process alive after its MCP client is
// gone, holding the port so no other client's server could reach Chrome Deck.
let shuttingDown = false;
function shutDown(reason: string): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  log(`shutting down: ${reason}`);
  bridge.close();
  process.exit(0);
}
process.stdin.on("end", () => shutDown("the MCP client closed stdin"));
process.stdin.on("close", () => shutDown("the MCP client closed stdin"));
process.on("SIGINT", () => shutDown("SIGINT"));
process.on("SIGTERM", () => shutDown("SIGTERM"));
