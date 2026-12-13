---
title: Data, backup and updates
description: Check storage usage, set log retention, export your settings and find the update command for your installation.
tutorial: data-backup
---

# Data, backup and updates

To save your settings, [export them from the console](#export-settings). To move message history and QQ sign-in data as well, make a [full backup](#full-backup).

![Storage categories for logs, transfers and account databases](/images/tutorials/storage.png)

## Locations

| Content                                                                  | Native             | Docker volume → path                |
| ------------------------------------------------------------------------ | ------------------ | ----------------------------------- |
| Password/2FA, connections, account confirmations, runtime and appearance | `config/`          | `nowluma_config` → `/app/config`    |
| Account message store and media                                          | `data/`            | `nowluma_data` → `/app/data`        |
| Runtime logs                                                             | `logs/`            | `nowluma_logs` → `/app/logs`        |
| QQ environment, credentials, auto-login, machine ID                      | QQ's own directory | `nowluma_qq-home` → `/home/nowluma` |

`dist/` is build output and is replaced on upgrade, so keep your own files elsewhere. Account confirmations live in `config/kernel-selections.json`, keyed by actual UIN. Do not copy them to another account by hand.

## Backup

### Export settings

Open **Settings → Service → Service configuration backup** and choose **Export backup**. The default export includes appearance, service settings and certificates. Turn on **Include sensitive settings** to add account confirmations, notification channels and OneBot configuration. Encrypt the backup and keep it private.

![Configuration backup and restore controls](/images/tutorials/backup.png)

### Full backup

To keep message history and your QQ sign-in data, stop the service so the database can finish writing before you copy the files.

```bash
nowluma stop
```

For Docker, back up all four volumes. For native installs, copy `config/`, `data/`, `logs/`, and QQ's user directory when you need login state. Backups can contain tokens, sessions and chat data, so encrypt them and restrict access.

Start again:

```bash
nowluma start
```

A backup is a copy of runtime data. Restore it into the original layout. Do not hot-copy a single database file into a running service.

## Restore

1. Stop the service.
2. Keep a copy of the current directories or volumes for rollback.
3. Restore `config/`, `data/` and `logs/` in their original structure. Replace QQ HOME only when you need the old login state.
4. Start and check sign-in, accounts, connections and logs.
5. If configuration is corrupt, the program reports the error and preserves the original file. Restore from a backup instead of overwriting it with defaults or deleting it.

For a settings export, open **Service → Restore backup** and select **Choose backup file**. Enable **Restore sensitive settings** if you need those contents. Review the overwrite confirmation and restart NowLuma after the restore. Older backups work even if they lack account confirmations. Review the current notice when reconnecting an account with an older confirmation or kernel selection. To move only the UI layout, use the export and import options under **Advanced**.

<span id="do-not" class="legacy-heading-anchor" aria-hidden="true"></span>

## Cleanup

- Under **Storage → Log retention**, set the size limit and retention days, then select **Save and apply**. To clear the logs immediately, select **Clear logs** and then **Confirm cleanup**. Temporary file cleanup skips active transfers.
- **Account databases**: clean message history, media index or reactions for the selected account. Online accounts cannot be cleaned. Cleaning all accounts requires every account offline and a confirmation phrase.
- **QQ HOME**: keep the whole HOME. It holds login state, the machine ID and QQ settings.
- **Unused connections and account records**: remove them in the UI first, then clean databases if needed. Do not edit JSON by hand.

Deletion is irreversible. Confirm the backup is readable first.

## QQ persistence and manual verification

Docker must keep the complete HOME volume, with `login.db` as one part of it. The app uses UID/GID 1000 and the config directory `XDG_CONFIG_HOME=/home/nowluma/.config`. The machine ID is created in HOME and reused after that.

Verify:

1. Sign in inside QQ and enable QQ's own auto-login.
2. Run `nowluma restart`.
3. Open the QQ desktop and see whether QQ restores the session. Treat the QQ window as the result, with the console health badge as a reference.
4. Run `nowluma stop` and `nowluma start`, or recreate the container, and confirm the volume is still used.

If QQ's server expires the session or requests verification, complete it in the QQ window. Keep native QQ directories in their original locations during upgrades.

## Upgrade

If you used the installer, run this command on the server to update the management script and Docker image together. It selects the latest stable release by default.

```bash
nowluma update
```

- Make a [full backup](#full-backup) before upgrading. For manual deployments, follow the [Compose and docker run instructions](install-docker.md#other-deployment-methods).
- Source deployment: update the checkout and run `nowluma start`.
- For native installs, select **Download update** and then **Restart to update**. To update manually, replace the program files in the release directory and keep `config/`, `data/`, `logs/` and the QQ directory.
- The program migrates database schemas itself. During migration the UI may mark accounts unavailable or migrating, so do not start duplicate instances.
- After upgrading, check accounts, connections, account confirmations and appearance. Confirmations persist per UIN. An account identity change or updated risk disclosure needs confirmation again.
- `docker compose down -v` deletes the named data volumes and QQ HOME, so do not use it to upgrade.

## Updater

Open **Settings → About** to check for updates. Under **Update sources**, choose **Auto**, **Direct GitHub** or **Custom mirror**. Auto tries GitHub first, then the other sources in order.

Stable installations receive stable releases only. Preview installations also get updates to newer previews (for example, rc.2 → rc.10). For Docker, open **Settings → About**, copy the [update command](install-docker.md#upgrade) for your installation method and run it on the server.

For mirrored downloads, the updater checks the files against `SHA256SUMS` or release metadata from the official GitHub release.

Release assets:

| Asset                                      | Purpose                                                         |
| ------------------------------------------ | --------------------------------------------------------------- |
| `Nowluma-v<version>-linux-x64-lite.tar.gz` | Linux x64 Lite package, used by runtime updates                 |
| `Nowluma-v<version>-win-x64-lite.zip`      | Windows runtime update archive, no bundled Node                 |
| `Nowluma-win32-x64-<version>.exe`          | Windows launcher with Node 24 and self-contained .NET, unsigned |
| `SHA256SUMS`                               | Checksums for all release files                                 |

Update packages keep `LICENSE`, `LICENSING.md`, `EULA.md` and `PRIVACY.md`. Connections drop briefly during restart. Your settings and data stay in place. Install only packages that include checksums.
