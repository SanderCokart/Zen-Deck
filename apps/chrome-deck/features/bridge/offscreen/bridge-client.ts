/**
 * The bridge WebSocket in the offscreen document. The MV3 worker sleeps
 * after ~30s idle and cannot hold a socket, so the offscreen document
 * (shared with the overlay whoosh speaker) owns the connection: it
 * authenticates with the settings token, forwards each command to the
 * worker over runtime messaging (which wakes it), and posts the reply
 * back. Reconnects with capped backoff until told to stop.
 */
import {
  CHROME_BRIDGE_PROTOCOL_VERSION,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";
import {
  CHROME_BRIDGE_COMMAND_TYPE,
  CHROME_BRIDGE_DOWN_TYPE,
  CHROME_BRIDGE_READY_TYPE,
  isChromeBridgePingMessage,
  isChromeBridgeStartMessage,
  isChromeBridgeStopMessage,
  type ChromeBridgeCommandResult,
} from "../model/chrome-bridge-messages";

const COMMAND_TIMEOUT_MS = 20_000;
const MAX_BACKOFF_MS = 30_000;

let socket: WebSocket | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let currentToken: string | undefined;
let currentPort = 0;
let stopped = true;
let failures = 0;

function bridgeUrl(port: number): string {
  return `ws://127.0.0.1:${port}`;
}

function scheduleReconnect(): void {
  if (stopped || reconnectTimer) {
    return;
  }
  failures += 1;
  const delay = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** Math.min(failures, 5));
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    connect();
  }, delay);
}

function connect(): void {
  if (stopped || !currentToken) {
    return;
  }
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const client = new WebSocket(bridgeUrl(currentPort));
  socket = client;

  let wasOpen = false;
  client.onopen = () => {
    failures = 0;
    wasOpen = true;
    void browser.runtime
      .sendMessage({ type: CHROME_BRIDGE_READY_TYPE })
      .catch(() => undefined);
    client.send(
      JSON.stringify({
        type: "hello",
        token: currentToken,
        protocolVersion: CHROME_BRIDGE_PROTOCOL_VERSION,
      }),
    );
  };

  client.onmessage = (event) => {
    void (async () => {
      let parsed: { id?: unknown; command?: unknown };
      try {
        parsed = JSON.parse(String(event.data)) as { id?: unknown; command?: unknown };
      } catch {
        return;
      }
      if (typeof parsed.id !== "string" || !parsed.command) {
        return;
      }
      const result = await forwardToWorker(parsed.command as ChromeBridgeCommand);
      if (socket === client && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ id: parsed.id, ...result }));
      }
    })();
  };

  client.onclose = () => {
    if (socket === client) {
      socket = undefined;
    }
    if (wasOpen) {
      wasOpen = false;
      void browser.runtime
        .sendMessage({ type: CHROME_BRIDGE_DOWN_TYPE })
        .catch(() => undefined);
    }
    scheduleReconnect();
  };
  client.onerror = () => {
    client.close();
  };
}

async function forwardToWorker(command: ChromeBridgeCommand): Promise<ChromeBridgeCommandResult> {
  try {
    const response = (await Promise.race([
      browser.runtime.sendMessage({ type: CHROME_BRIDGE_COMMAND_TYPE, command }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Chrome Deck worker did not answer in time.")), COMMAND_TIMEOUT_MS),
      ),
    ])) as ChromeBridgeCommandResult | undefined;
    if (response?.ok) {
      return { ok: true, result: response.result };
    }
    return { ok: false, error: response?.ok === false ? response.error : "Chrome Deck worker did not answer." };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function start(token: string, port: number): void {
  const changed = token !== currentToken || port !== currentPort;
  currentToken = token;
  currentPort = port;
  stopped = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  failures = 0;
  if (changed && socket) {
    socket.close();
    socket = undefined;
  }
  connect();
}

function stop(): void {
  stopped = true;
  currentToken = undefined;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = undefined;
  }
  socket?.close();
  socket = undefined;
}

/** Registers the start/stop/ping listener in the offscreen document. */
export function initChromeBridgeClient(): void {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (isChromeBridgeStartMessage(raw)) {
      start(raw.token, raw.port);
      return;
    }
    if (isChromeBridgeStopMessage(raw)) {
      stop();
      return;
    }
    if (isChromeBridgePingMessage(raw)) {
      void browser.runtime
        .sendMessage({ type: CHROME_BRIDGE_READY_TYPE })
        .catch(() => undefined);
    }
  });
}
