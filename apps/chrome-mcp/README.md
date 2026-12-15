# Chrome Deck MCP server

Lets Claude, Cursor and other MCP clients drive the same Deck the Chrome Deck
search uses: spaces, folders, tabs (loaded and unloaded), timers, tab todos,
tabless custom todos, traffic-light colors, tags, pinned URLs, GitHub/GitLab
labels — addressed by Deck tab id throughout. Host overrides stay in the
extension UI (they are Zen Deck-only). Layout create/rename/move is one tool
(`chrome_apply_patch`); close, delete, and the rest take ids.

```
MCP client ──stdio──▶ chrome-deck-mcp ◀──WebSocket (127.0.0.1:47653)── Chrome Deck extension ──▶ Chrome
```

This is a standalone app in the browser-deck monorepo (`apps/chrome-mcp`),
separate from Zen Deck's MCP server (`apps/zen-deck/mcp`, port 47652) so both
browsers can be driven at once. Modeled on Zen Deck's ZenMCP
(`apps/zen-deck/mcp`) — same stdio front, loopback bridge, token pairing
and port takeover — adapted where Chrome differs: Deck tab ids instead
of browser tab ids, flat folders, essentials/pins as Deck state, and an
offscreen-document socket because the MV3 worker sleeps. Zen Deck-only:
host overrides. Chrome Deck-only: Deck-owned spaces/essentials,
unload-keeps-the-row, by-issue grouping tools. The server listens on loopback only. The
extension dials in from its offscreen document (the MV3 worker cannot hold
a socket) and must present a token you generate in its settings, so nothing
else on your machine or on the web can drive Chrome through it.

## Install

You need the Chrome Deck extension (from the same release as this server)
and [Node.js](https://nodejs.org) 20 or newer.

### 1. Get the server

Every Chrome Deck GitHub release attaches `chrome-deck-mcp.mjs`: one
self-contained file with no dependencies to install. Put it somewhere
stable, because your MCP client will point at this path. (Until such a
release exists, build it from source — see Development.)

macOS or Linux:

```bash
mkdir -p ~/.chrome-deck && curl -fL -o ~/.chrome-deck/chrome-deck-mcp.mjs https://github.com/SanderCokart/browser-deck/releases/download/chrome-v1.0.0/chrome-deck-mcp.mjs
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.chrome-deck" | Out-Null; Invoke-WebRequest https://github.com/SanderCokart/browser-deck/releases/download/chrome-v1.0.0/chrome-deck-mcp.mjs -OutFile "$HOME\.chrome-deck\chrome-deck-mcp.mjs"
```

Check it runs. It prints the release version. Replace `<home>` with your home folder, for example `/Users/you` or `C:/Users/you`:

```bash
node <home>/.chrome-deck/chrome-deck-mcp.mjs --version
```

### 2. Turn the bridge on in Chrome Deck

Open Chrome Deck's settings, tick **AI agents (MCP) → Let a local MCP server control Chrome** (the module shows in the Dev preset), and copy the token it shows. Storing a token is what turns the bridge on; the extension reconnects whenever the token changes. Turning it off deletes the token.

### 3. Register the server with your MCP client

Pass the token as `CHROME_BRIDGE_TOKEN` and use the absolute path to the file.

**Claude Code**

```bash
claude mcp add chrome-deck -e CHROME_BRIDGE_TOKEN=<token> -- node <home>/.chrome-deck/chrome-deck-mcp.mjs
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`~/.cursor/mcp.json` or a project’s `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "chrome-deck": {
      "command": "node",
      "args": ["<home>/.chrome-deck/chrome-deck-mcp.mjs"],
      "env": { "CHROME_BRIDGE_TOKEN": "<token>" }
    }
  }
}
```

Chrome Deck's settings page can also copy this fragment for you, or add the server to Cursor with one click (**Add to Cursor**), then replace the path placeholder with where you saved the file.

Desktop apps don't always see the `PATH` from your shell, especially with version managers such as nvm, mise or fnm. If the client says it cannot find `node`, set `command` to Node's full path (`which node` on macOS/Linux, `where.exe node` on Windows).

### 4. Check the connection

Ask the agent to call `chrome_status`. Within a few seconds of the client starting the server it should report `"connected": true`. The extension dials in from its offscreen document and retries with backoff while no server is listening. If it isn't connected, the `problem` field says why: wrong token, no connection yet, another server holding the port, or a version mismatch.

**New token** in the settings disconnects any client still using the old token. Turning the option off deletes the token, and the extension stops connecting.

### Updating

Update the extension and the server together: install the new Chrome Deck release, then run the download command again and restart your MCP client. When they come from different releases and the bridge protocol has changed, `chrome_status` reports a version mismatch rather than failing silently.

## Remote agents over SSH

Use this when the agent runs on another machine, such as a Linux server, and Chrome runs on your own computer. The bridge always connects to `127.0.0.1:47653` on the machine where Chrome runs, so an SSH tunnel carries that port from your computer to the server:

```
Server:    Claude / Cursor ─▶ chrome-deck-mcp ◀─ 127.0.0.1:47653 ─┐
                                                                     │  SSH tunnel
Your PC:   Chrome Deck extension ─▶ 127.0.0.1:47653 ────────────────┘
```

The bridge stays on loopback at both ends, so nothing on the network can reach it directly.

### Requirements

- Chrome, the extension and the bridge (step 2 above) are on your computer, with the token copied.
- The server has `chrome-deck-mcp.mjs` (step 1) and its client is registered with the same token (step 3). Use the server's paths, not your computer's.
- You can log in to the server with an SSH key and no password prompt. Background tunnels can't answer a prompt, so set up key-based login first.

### 1. Set up the tunnel

Add a host entry to `~/.ssh/config` on your computer (`%USERPROFILE%\.ssh\config` on Windows). Replace the placeholders with your server's address and login name:

```
Host chrome-bridge
    HostName <server>
    User <user>
    LocalForward 47653 127.0.0.1:47653
    ExitOnForwardFailure yes
    ServerAliveInterval 30
```

Run the tunnel once in a terminal. The first time, ssh asks you to accept the server's host key:

```bash
ssh -N chrome-bridge
```

The command stays in the foreground and prints nothing while the tunnel is open. Leave it running, or stop it with Ctrl+C. `ExitOnForwardFailure` makes ssh exit with an error when port 47653 is already in use, instead of quietly opening a session without the forward.

Once the tunnel is up, Chrome Deck connects by itself. The extension retries every few seconds, slowing to once a minute while nothing answers.

### 2. Keep the tunnel running

Running `ssh -N chrome-bridge` by hand works only while the terminal stays open. These steps start it at login and restart it if the connection drops.

**Windows.** Run this in PowerShell once. It registers a task that starts the tunnel at logon and restarts it every minute if ssh exits. It uses the OpenSSH client that ships with Windows 10 and 11; if `ssh.exe` isn't there, install the "OpenSSH Client" optional feature.

```powershell
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"& 'C:\Windows\System32\OpenSSH\ssh.exe' -N -o BatchMode=yes chrome-bridge`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel' -Action $action -Trigger $trigger -Settings $settings -Description 'Forwards the Chrome Deck MCP bridge port to the server.'
Start-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel'
```

To remove it: `Unregister-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel' -Confirm:$false`.

**macOS.** Find the path to ssh with `which ssh`, then save this as `~/Library/LaunchAgents/com.chrome-deck.tunnel.plist`. Replace `/usr/bin/ssh` if `which` printed something else.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0" encoding="UTF-8"?>
<dict>
  <key>Label</key>
   <string>com.chrome-deck.tunnel</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/ssh</string>
    <string>-N</string>
    <string>chrome-bridge</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
   <true/>
</dict>
</plist>
```

Load it with `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.chrome-deck.tunnel.plist`.
To stop it, run `launchctl bootout gui/$(id -u)/com.chrome-deck.tunnel`. If your key has a passphrase, add `AddKeysToAgent yes` and `UseKeychain yes` to the `chrome-bridge` host entry, and run `ssh-add` once so the key is in the keychain.

### 3. Register the server on the remote machine

On the server, follow [Register the server with your MCP client](#3-register-the-server-with-your-mcp-client) with the token from your computer and the server's own path to `chrome-deck-mcp.mjs`. The client on the server starts the server itself, and the server connects to the bridge through the tunnel. You don't run the server on your computer.

### 4. Check the connection

With the tunnel up and Chrome open, ask the agent on the server to call `chrome_status`. It should report `"connected": true`. The server's own bridge listens on its loopback port, so `bridge: listening` is normal. If it reports `"has not connected"`, check the tunnel first: the ssh session should be running, and the port is free on your computer. Then check the token in the server's client config.

Keep the token on the server private. Anyone who can log in to the server can reach the bridge port and must still have the token to drive Chrome. Only use the tunnel on a server you trust.

## Tools

| Tool                                     | What it does                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `chrome_status`                          | Whether Chrome Deck is connected; if not, why (see [Troubleshooting](#troubleshooting))           |
| `chrome_list_tabs`                       | Totals per space and folder, then tabs (Deck IDs live here; loaded and unloaded alike)            |
| `chrome_list_folders`                    | Folders, including empty ones, with space and section                                             |
| `chrome_apply_patch`                     | Create, rename and move spaces, folders and tabs as a tree; `dryRun` returns the plan             |
| `chrome_activate_tab`                    | Focus a tab (loads it first if unloaded, switches space/window if needed)                         |
| `chrome_close_tab`                       | Delete tabs entirely (`deckTabIds`); pins and essentials included                                 |
| `chrome_unload_tab`                      | Unload tabs; the Deck row stays, keeping name, timers and todos                                   |
| `chrome_delete_folder`                   | Delete folders **and every tab in them** (`folderIds`)                                            |
| `chrome_delete_space`                    | Delete spaces and the tabs in them (essentials kept); cannot delete the last space                |
| `chrome_move_tab`                        | Place a tab directly after another tab in the same space section or folder                        |
| `chrome_get_pinned_url`                  | Stored restore URL of a pinned or essential tab, plus the page currently open there               |
| `chrome_set_pinned_url`                  | Set that stored URL (`deckTabId` + http(s) `url`); does not navigate the tab                      |
| `chrome_replace_pinned_url_with_current` | Store the page the tab shows now as its restore URL                                               |
| `chrome_list_timers`                     | Running tab timers with the tab, its label and when it ends                                       |
| `chrome_set_timer`                       | Set a timer (`deckTabIds` + `when`, such as `45m` or `every 25 minutes`); omit `when` to clear    |
| `chrome_list_todos`                      | Tabs marked as todo, with title, URL and where they sit                                           |
| `chrome_set_todo`                        | Mark tabs as todo, or `"done"` to clear them                                                      |
| `chrome_list_custom_todos`               | Tabless todos (title, timer, status)                                                              |
| `chrome_add_custom_todo`                 | Create a tabless todo (`title`, optional `when` like `20m` or `every weekday at 9am`)             |
| `chrome_delete_custom_todo`              | Delete tabless todos by `ids` from `chrome_list_custom_todos`                                     |
| `chrome_set_color`                       | Traffic light: `red`, `orange`, `green`, or `none` to clear                                       |
| `chrome_list_tags`                       | Tag definitions (id, name, color) configured in Chrome Deck settings                              |
| `chrome_set_tags`                        | Replace the tags on tabs with the given tag IDs (`[]` clears)                                     |
| `chrome_detect_forge_tabs`               | Label every loaded GitHub and GitLab tab (issue, PR or MR number and title); `dryRun` previews it |

Tool results are JSON. Tab lists leave out favicons, which are large data URLs an agent has no use for.

### Examples

**How many tabs are open, without listing them.** `chrome_list_tabs` with `{ "fields": "counts" }`:

```json
{
  "totalTabs": 42,
  "essentialTabs": 3,
  "tabsBySpace": [
    {
      "spaceId": "3f2a…",
      "spaceName": "General",
      "active": true,
      "tabCount": 30,
      "folders": [{ "folderId": "1712…", "folderName": "Google", "path": "Google", "tabCount": 3 }]
    },
    { "spaceId": "9c41…", "spaceName": "Work", "tabCount": 9, "folders": [] }
  ]
}
```

**Every tab in one call.** `{ "groupBy": "none", "fields": "titles" }` returns a flat `tabs` list keyed by `deckId`. There is no paging: one call always includes every matching tab.

`chrome_list_tabs` options:

| Option     | Values                                                   | Default       |
| ---------- | -------------------------------------------------------- | ------------- |
| `fields`   | `counts`, `titles`, `titles_urls`, `full`                | `titles_urls` |
| `groupBy`  | `space`, `folder` (space, then folder), or `none` (flat) | `space`       |
| `spaceId`  | only this space                                          |               |
| `folderId` | only this folder                                         |               |

Essential tabs are shared by every space, so they never appear under a space. They are listed under `essentials`, marked `"global": true`, and have `"spaceId": null`. Unloaded tabs carry `"unloaded": true` and `chromeTabId: null`. A tab with a traffic-light color includes `"color": "red"` (or `orange` / `green`). Rename a tab with `chrome_apply_patch` (`type: "tab"`, `id`, `name`).

**Edit a pinned tab's restore URL.** `chrome_get_pinned_url` with `{ "deckTabId": "…" }` returns `url` (what the tab restores to) and `currentUrl` (the page open now). `chrome_set_pinned_url` changes the stored URL without navigating. `chrome_replace_pinned_url_with_current` stores the page open now (with its title and icon).

**Color tabs red, orange or green.** `chrome_set_color` with `{ "deckTabIds": ["…"], "color": "green" }`. `"color": "none"` clears it. Color also shows on `chrome_list_tabs`.

Deck IDs are stable across reloads and restarts — that is the point of Deck-owned state. Chrome tab IDs (`chromeTabId` in `full` mode) are informational only and change across sessions; always address tabs by `deckId`.

**A nested layout in one call.** `chrome_apply_patch` with a space whose children inherit its id:

```json
{
  "nodes": [
    {
      "type": "space",
      "name": "Client",
      "children": [
        {
          "type": "folder",
          "name": "Docs",
          "children": [{ "type": "tab", "name": "Drive", "url": "https://drive.google.com/" }]
        }
      ]
    }
  ]
}
```

Each node in the result is `created`, `patched`, `moved` or `failed`, with the resolved id. `dryRun: true` returns that plan without changing Chrome. Nested children do not need `spaceId` or `folderId`. New tabs need a `url`. Patching an existing tab does not change its URL.

## Behaviour worth knowing

- **Folders are flat and hold a section each.** A tab filed into a pinned folder is a pin; into a normal folder, a normal tab. A folder nested under a folder in a patch lands as a sibling in the same space.
- **Deleting a folder deletes its tabs**, loaded ones included. `chrome_delete_folder` is destructive in a way Zen Deck's empty-only delete is not.
- **Closing and unloading are different.** `chrome_close_tab` removes Deck rows entirely. `chrome_unload_tab` keeps the row (the Chrome Deck equivalent of Zen Deck's close on a pin, for every kind).
- **`chrome_apply_patch` creates when a node has no `id`**, so repeating a create-heavy tree will duplicate unless you pass the ids back. It does not close or delete.
- **Essential tabs** are marked with `"essential": true` on a tab node (and cleared with `false`). Patch clears essential before a move, then sets it last.
- **Reordering stays within a section.** `chrome_move_tab` moves within one space section or folder; move across sections with `chrome_apply_patch` (`pinned`, `folderId`) instead.
- **One server owns the bridge.** Only one process can listen on port 47653. A server that starts takes the port over from one already running (for example from another Cursor window or MCP client). The older server then reports that it was taken over and stays passive, and it takes the port back once the newer server exits. Restart that client to use it again. A server only takes over with the token, and only from a build of the same bridge protocol. `CHROME_BRIDGE_PORT` changes the server's port for testing only; the extension always connects to 47653.
- **The socket lives in an offscreen document.** The MV3 worker sleeps, so Chrome Deck holds the WebSocket in its offscreen page and wakes the worker per command. If Chrome closes the offscreen document, a one-minute keepalive alarm recreates it and reconnects.

## Troubleshooting

`chrome_status` reports `connected`, the bridge state, this server's `pid` and `version`, and, when something is wrong, a `problem` that says what to do:

| `bridge` or `problem`                                     | Meaning and fix                                                                                                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `held`: "held by another chrome-deck MCP server"          | Another MCP client's server owns the port (`portHolder` has its process ID). Quit that client or remove the server from its config.                                                  |
| `yielded`: "taken over by another chrome-deck MCP server" | A newer server with the same token took this port. This process stays passive and retries when the other exits. Restart this MCP client to take it back.                             |
| `transient`: "briefly unavailable"                        | The port was released moments ago, for example a connection in TIME_WAIT. It retries every second.                                                                                   |
| `other-program`                                           | Something else is using port 47653. Stop that program.                                                                                                                               |
| "has not connected since this server started"             | Chrome isn't open, the installed extension has no bridge, or "AI agents (MCP)" is off in the Dev preset settings.                                                                    |
| "token does not match CHROME_BRIDGE_TOKEN"                | Copy the token again from the extension's settings, update your MCP config, and restart the client.                                                                                  |
| "Version mismatch"                                        | The extension and the server come from different releases. Install both from the same one.                                                                                           |
| "Chrome Deck disconnected at …"                           | Chrome closed or restarted; it reconnects within a minute once it is open.                                                                                                           |
| SSH: `bind [127.0.0.1]:47653: Address already in use`     | Your computer already runs a chrome-deck server on port 47653. Quit the MCP client that started it, or run the tunnel again (see [Remote agents over SSH](#remote-agents-over-ssh)). |

## Development

- Releases attach `dist/chrome-deck-mcp.mjs` next to the extension zip (see `apps/chrome-deck/scripts/release.mjs`); `scripts/build.mjs` stamps the package version into it.
- `pnpm build` at the repo root, or `pnpm --filter chrome-mcp build` here, bundles the server to `dist/chrome-deck-mcp.mjs`. Point your client at that path.
- `src/server.ts` is the entry point, `src/tools.ts` defines the tools, and `src/bridge-server.ts` is the WebSocket side.
- The wire protocol shared with the extension lives in `@browser-deck/deck/shared/messaging/chrome-bridge-protocol`. The extension side is `apps/chrome-deck/features/bridge/` (offscreen WebSocket client plus Deck-state command handlers).
- To add an operation: add a command to `chromeBridgeCommandSchema`, handle it in `chrome-bridge-commands.ts`, then register a tool in `src/tools.ts`.
- End-to-end check against the real extension: `pnpm --filter chrome-deck verify:mcp` builds both, loads Chrome Deck unpacked in Chromium, pairs a token, and drives representative tools over stdio.

Credits: fork of [Anton Dobrovinskiy's Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search)
(MIT), through Zen Deck. UI kit and sounds: [Shu Ding's SPEC-01](https://github.com/shuding/spec-01).
