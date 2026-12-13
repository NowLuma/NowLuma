---
title: Troubleshooting
description: Locate login, QQ attach, account confirmation, desktop, bot, data and UI problems, and recover without losing data.
tutorial: troubleshooting
---

# Troubleshooting

Identify which layer is failing. Keep the original error and change one thing at a time.

![Runtime directories and deployment diagnostics](/images/tutorials/deployment-diagnostics.png)

## Where to look

| Symptom                                        | Start                                                                   |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| Console unreachable or sign-in fails           | “Login and console”, [Access and network](access-network.md)             |
| No QQ, attach fails, new account confirmation  | “QQ sessions and account confirmation”, [QQ sessions](qq-connection.md) |
| Desktop blank or disconnected                  | “Desktop”                                                               |
| Bot receives nothing                           | “Bot connections”, [Bot connections](onebot-config.md)                   |
| Messages, logs or databases                    | “Data and storage”, [Logs](logs.md)                                     |
| Layout or animation problems                   | “Pages and appearance”                                                  |

Run first:

```bash
nowluma doctor
nowluma logs
```

For native installs, check the startup terminal and `logs/`.

## Login and console

- **`nowluma` not found**. Sign in as the user who installed NowLuma and add the command directory to `PATH`. For non-root installs the default is `~/.local/bin`.
- **Stuck at `初始化中…`**: the service is not running, the port conflicts, or a proxy rewrites `/api/`. Check the process, port and proxy.
- **`登录失败`**: use the console access password. If 2FA is on, enter the code or a recovery code.
- **`协议状态加载失败`**: the console cannot confirm the notice state, so it blocks entry. Check `/api/agreements`, proxy rewrites and server time, then click `重新加载`.
- **Signed out immediately**: rewritten cookies, Host or protocol mismatch, or clock skew. A recent password change also expires other sessions.
- **Forgot password or lost 2FA**: back up and reset `config/webui.json` with the [recovery steps](first-run.md#forgot-password-or-lost-2fa). 2FA and sessions are cleared.

## QQ sessions and account confirmation {#qq-sessions-and-account-kernel}

| Symptom                                    | Cause and action                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `No eligible QQ process detected`                 | Open and sign in to QQ, then click `刷新`. On Docker, also check `/proc`, `SYS_PTRACE` and matching users |
| Stuck at `加载中`                          | Once an error appears, check the native component architecture and permissions                        |
| Stuck at **Waiting for connection**                        | Use `Refresh connection` to reconnect. If it still fails, check ports, permissions and the log                    |
| Stuck at `等待登录`                        | Complete sign-in inside QQ, then click `已登录，检查状态`                                               |
| Online but no bot messages                 | Check endpoints and tokens in [Bot connections](onebot-config.md)                                      |
| Confirmation dialog does not open          | No actual UIN recognised. Sign in to QQ first, then click `加载` again                                  |
| Asked to confirm again                     | New account or updated risk disclosure. Confirm for the current UIN and risk version                   |
| Local account differs from channel account | Check which account is signed in to QQ, then retry                                                     |
| Unload failed                              | Restart QQ as prompted. Configuration and QQ data stay in place                                        |

If you unloaded a process, click `加载` to connect it again.

## Desktop

- **Entry missing**: check [the server's desktop gateway](qq-connection.md#open-qq-desktop). A native install uses the local QQ window.
- **Blank or unreachable**: confirm the console session is valid, onboarding is complete, and the proxy keeps `/desktop/` and the WebSocket upgrade.
- **Authentication fails**: the desktop uses the console session, with no separate VNC password. Sign in again after logout or a password change.
- **QQ does not auto-login**: QQ controls this. Check the full HOME volume, the QQ auto-login setting and the server session. See [manual verification](data-backup.md#qq-persistence-and-manual-verification).

## Bot connections

- **Cannot connect**: check that the connection is enabled and that the address, port, path and token match the copied values. Copied addresses leave out the token, so enter it separately.
- **`未启用`**: turn on the row's switch. To remove the connection, delete the row.
- **`应用失败`**: the configuration saved but hot reload failed. Read the hover error and log, fix the issue and save again.
- **Token change dropped bots**: old connections stop working. Update them with the new token and reconnect.
- **Saved while offline**: the row reads `已保存，下次连接时应用`. Verify after the account connects.
- **Multiple accounts**: give each listener its own port.

## Data and storage

- **Disk full**: check Storage usage, then clean logs or inactive temporary data. Keep QQ HOME.
- **Database preparing**: wait for migration. On failure, read the error, and the program keeps the files and retries automatically. Do not start multiple instances.
- **Corrupt configuration**: the program reports the error and preserves the file. Restore from a backup instead of overwriting it with defaults.
- **QR scan required after restart**: complete verification in the QQ window.
- **Accounts missing after upgrade**: check that volumes or directories are still mounted, UID matches, and `down -v` was not used.
- **Still on the old version after updating**. Run `nowluma update` and check the pull and startup results. For older scripts, use the [one-time upgrade](install-docker.md#upgrade) first.

## Pages and appearance

- **Broken layout**: go to **Dashboard → Edit layout → Restore defaults**.
- **Navigation item missing**: **Dashboard** and **Settings** stay visible. Restore other pages under **Workspace management → Edit navigation**.
- **Page broken**: append `?safe-mode=1` to disable custom CSS temporarily.
- **Too much animation**: try `减弱动效` and `关闭全部动效`. The system reduced-motion setting takes priority.
- **Still slow in low mode**: remove the wallpaper, reduce widgets, or use a lighter browser.
- **Low contrast**: enable high contrast. A low-contrast accent offers a reset.

## Logs and debug

- Stream `未连接`: check the service and network, then click refresh. Entries already read stay visible.
- Missing events: clear the search, then check level filters and auto-scroll.
- TRACE export fails: confirm TRACE is enabled, the file exists and the disk is writable.
- **Debug call fails**: keep the error text. Before retrying a write, check whether the first call already took effect.

## Recovery matrix

| Action                          | Scope                                      | Reversible?                                  |
| ------------------------------- | ------------------------------------------ | -------------------------------------------- |
| `恢复默认` layout               | Connection overview layout and widgets     | Can edit again, old layout is not restored   |
| `重置全部` UI config            | Appearance, layout, navigation, custom CSS | Not reversible, accounts and messages remain |
| Remove `config/webui.json`      | Password, 2FA, sessions                    | Restorable from backup, account data remains |
| Clean account database category | Selected messages/media/reactions          | Irreversible, back up first                  |
| `down -v` / delete volumes      | All program data and QQ HOME               | Irreversible, never for upgrades             |
| Unload QQ injection             | Current session disconnects                | Can load again, config and data remain       |

Before a recovery action that changes data, stop the service and [check your backup](data-backup.md#backup).
