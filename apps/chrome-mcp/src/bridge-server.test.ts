import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { ChromeBridge } from "./bridge-server";

const TOKEN = "test-token";

function nextMessage(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out waiting for a message")), 5_000);
    socket.once("message", (data) => {
      clearTimeout(timer);
      resolve(JSON.parse(data.toString()) as Record<string, unknown>);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function connect(port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`);
    socket.once("open", () => resolve(socket));
    socket.once("error", reject);
  });
}

let bridge: ChromeBridge | undefined;
let client: WebSocket | undefined;

afterEach(() => {
  client?.terminate();
  client = undefined;
  bridge?.close();
  bridge = undefined;
});

async function startBridge(): Promise<ChromeBridge> {
  bridge = new ChromeBridge({ token: TOKEN, port: 0, version: "test" });
  await bridge.start();
  return bridge;
}

describe("ChromeBridge", () => {
  it("round-trips a command after a correct hello", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", token: TOKEN, protocolVersion: 1 }));
    await expect(nextMessage(client)).resolves.toMatchObject({ type: "welcome" });
    expect(server.status()).toMatchObject({ connected: true, bridge: "listening" });

    const pending = server.request({ type: "listSpaces" });
    const request = await nextMessage(client);
    expect(request.command).toEqual({ type: "listSpaces" });
    client.send(
      JSON.stringify({ id: request.id, ok: true, result: [{ id: "s1", name: "Work" }] }),
    );
    await expect(pending).resolves.toEqual([{ id: "s1", name: "Work" }]);
  });

  it("rejects a wrong token and says so in status", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", token: "wrong", protocolVersion: 1 }));
    await expect(nextMessage(client)).resolves.toMatchObject({ type: "rejected" });
    expect(server.status().problem).toMatch(/token does not match CHROME_BRIDGE_TOKEN/);
  });

  it("rejects a mismatched protocol version with update advice", async () => {
    const server = await startBridge();
    client = await connect(server.port);
    client.send(JSON.stringify({ type: "hello", token: TOKEN, protocolVersion: 99 }));
    await expect(nextMessage(client)).resolves.toMatchObject({ type: "rejected", reason: "protocol" });
    expect(server.status().problem).toMatch(/Version mismatch/);
    expect(server.status().problem).toMatch(/chrome-deck-mcp\.mjs/);
  });

  it("refuses commands while Chrome Deck is not connected", async () => {
    const server = await startBridge();
    await expect(server.request({ type: "listSpaces" })).rejects.toThrow(/has not connected/);
  });
});
