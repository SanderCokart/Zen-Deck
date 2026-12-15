/**
 * Runtime messages between the background worker and the offscreen
 * document that hosts the bridge WebSocket. The worker has no DOM and
 * sleeps within ~30s, so the socket lives in the offscreen document
 * (shared with the overlay whoosh speaker); commands are forwarded to
 * the worker over `runtime.sendMessage`, which wakes it.
 */
import type { ChromeBridgeCommand } from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";

export const CHROME_BRIDGE_START_TYPE = "chrome-bridge-start";
export const CHROME_BRIDGE_STOP_TYPE = "chrome-bridge-stop";
export const CHROME_BRIDGE_PING_TYPE = "chrome-bridge-ping";
export const CHROME_BRIDGE_READY_TYPE = "chrome-bridge-ready";
export const CHROME_BRIDGE_DOWN_TYPE = "chrome-bridge-down";
export const CHROME_BRIDGE_COMMAND_TYPE = "chrome-bridge-command";

export type ChromeBridgeStartMessage = {
  type: typeof CHROME_BRIDGE_START_TYPE;
  token: string;
  port: number;
};

export type ChromeBridgeCommandMessage = {
  type: typeof CHROME_BRIDGE_COMMAND_TYPE;
  command: ChromeBridgeCommand;
};

export type ChromeBridgeCommandResult =
  | { ok: true; result: unknown }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isChromeBridgeStartMessage(raw: unknown): raw is ChromeBridgeStartMessage {
  return (
    isRecord(raw) &&
    raw.type === CHROME_BRIDGE_START_TYPE &&
    typeof raw.token === "string" &&
    typeof raw.port === "number"
  );
}

export function isChromeBridgeStopMessage(raw: unknown): boolean {
  return isRecord(raw) && raw.type === CHROME_BRIDGE_STOP_TYPE;
}

export function isChromeBridgePingMessage(raw: unknown): boolean {
  return isRecord(raw) && raw.type === CHROME_BRIDGE_PING_TYPE;
}

export function isChromeBridgeCommandMessage(raw: unknown): raw is ChromeBridgeCommandMessage {
  return isRecord(raw) && raw.type === CHROME_BRIDGE_COMMAND_TYPE && "command" in raw;
}
