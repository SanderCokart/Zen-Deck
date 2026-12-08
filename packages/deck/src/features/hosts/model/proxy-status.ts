import type { HostProxyReport, HostProxyStatus } from "../../../shared/types";

/** "proxy :51234 · 12 routed · 4 connected · 2 open" plus the last error, for one IP. */
export function formatProxyStatus(status: HostProxyStatus | undefined): string {
  if (!status) {
    return "proxy not started yet";
  }
  const parts = [
    status.port ? `proxy :${status.port}` : "proxy not running",
    `${status.routed} routed`,
    `${status.connected} connected`,
    `${status.open} open`,
  ];
  return status.lastError
    ? `${parts.join(" · ")} · last error: ${status.lastError}`
    : parts.join(" · ");
}

export interface ProxyHealth {
  state: "running" | "stopped" | "error";
  /** Every proxy's stats and the log path, one per line, for a tooltip. */
  detail: string;
}

/** The footer's one-word state: error when any proxy failed, running when one is up. */
export function summarizeProxyHealth(report: HostProxyReport): ProxyHealth {
  const state = report.proxies.some((proxy) => proxy.lastError)
    ? "error"
    : report.proxies.some((proxy) => proxy.port)
      ? "running"
      : "stopped";
  const lines = report.proxies.map((proxy) => `${proxy.ip}: ${formatProxyStatus(proxy)}`);
  if (report.logPath) {
    lines.push(`Error log: ${report.logPath}`);
  }
  return { state, detail: lines.join("\n") || "No proxy has started yet." };
}
