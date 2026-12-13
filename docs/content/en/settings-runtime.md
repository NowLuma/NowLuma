---
title: 'Settings: runtime and services'
description: Global config, storage cleanup, notification channels, WebUI and desktop services, TLS, configuration backup, updates, privacy and feedback, and developer tools.
tutorial: settings-runtime
---

# Settings: runtime and services

Before changing the service listener, make sure an SSH tunnel or another recovery path works.

![Service listener and runtime settings](/images/tutorials/settings-service.png)

These categories control how the service runs, how long data is kept, where notifications go and how updates are installed. Appearance and account settings are in [Settings: appearance and account](settings-console.md).

## Global config

These settings apply to every account:

| Setting                  | Effect                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| rkey fallback            | Ordered services used when the kernel cannot obtain an rkey. Empty disables it, and self-hosting is recommended   |
| Video upload connections | 1–4, applied to the next upload. Short videos stay single-connection, and speed depends on the network and server |
| Music signing service    | Signing endpoint for music cards. Empty uses the built-in service                                                 |

Success reads `全局配置已更新`. Invalid entries are reported as ignored. Configuration lives under `config/`, not in the account database.

## Storage

`空间用量` totals logs, account databases and temporary transfer data. The log section shows file count, active files and dropped lines.

### Log retention

- `日志总量上限（MB）`: must be greater than 0 and always applies.
- `保留天数`: `0` means eviction by size only.
- `按账号额外写入日志`: also writes account-context lines into per-account folders, which increases usage.
- `保存并应用` takes effect immediately, with no restart.

### Cleanup

| Item                    | Behaviour                                                                   |
| ----------------------- | --------------------------------------------------------------------------- |
| Logs                    | Rotate active files first, then delete old logs and keep a fresh empty file |
| Temporary transfer data | Delete inactive items while keeping active uploads and downloads            |
| Account databases       | Per account and category: message history, media index, reactions           |

Account cleanup removes only the selected category and its related files. Configuration, credentials and exported chats stay in place. Online accounts cannot be cleaned. Cleaning all accounts requires every account offline and a confirmation phrase. Deletion is irreversible, so back up first.

## Notifications

`去抖窗口（秒）` controls online and offline notifications. A disconnect must last beyond the window before notifying, and recovery notifies too. `0` notifies immediately.

`通知渠道` supports Webhook and email. A channel needs an ID and display name, plus:

- Webhook: URL and optional headers.
- Email: SMTP host, port, username, password or authorisation code, sender, recipients and subject template.

Use `测试` to check the channel. To receive events for a particular account, save the channel, then select it under Bot connections → `消息行为` → `上下线通知渠道`.

## Services

### WebUI listener

- `端口`: WebUI listener port, default `5099`.
- `绑定地址`: `127.0.0.1` for local access only, `0.0.0.0` for all interfaces. The page warns that LAN access needs HTTPS and strong credentials.
- `信任代理 (trust-proxy)`: set this only behind a trusted reverse proxy.
- `自动连接已打开的 QQ`: after a restart, automatically connect signed-in accounts with a recognised UIN and the current account confirmation. For first attach and manual stops, see [QQ sessions](qq-connection.md#saving-is-not-attaching).

Restart NowLuma after saving listener settings.

### QQ desktop

`noVNC 端口` and `桌面地址（可选）` can be saved. To enable the built-in desktop entry, the Linux server must apply the [desktop gateway on the console address](access-network.md#desktop-authentication).

### HTTPS / TLS

Prepare a valid PEM certificate and private key. The key is written only to `config/key.pem` (0600) and never shown in the page. Invalid certificates are rejected. After TLS is enabled, a certificate that cannot load makes WebUI startup fail, so fix the certificate and start again.

### Service configuration backup

This backup covers appearance, service settings and certificates. Message databases are separate. Notification channels, OneBot configuration and per-account connection confirmations (`kernel-selections.json`) are included only when sensitive export is enabled. Without sensitive files, these items are skipped and no risk confirmation is needed.

- Sensitive export includes WebUI login state, the TLS private key, channel URLs, OneBot tokens and per-UIN connection confirmations. Keep it encrypted.
- Connection confirmations are parsed strictly on restore. Malformed data, a false acknowledgement or an invalid UIN is rejected. Restored files use mode 0600. An old risk version stays as-is and still needs confirmation for the current version.
- Restoring sensitive data overwrites the current login state, key, channels and tokens. An unknown backup password can lock you out. Older backups without connection confirmations still work.
- The restore validates first and rolls back failed writes. Restart after success. A service snapshot replaces the saved configuration only and leaves the live connection authorisation and process state alone.

### Runtime and storage locations

This shows the working directory, service HOME, and the config, media and log paths, plus writability. `复制诊断` copies the details. Tokens, passwords and QQ login databases are left out.

## Advanced

`自定义 CSS` applies after sign-in, not to the login page, with a limit of 50,000 characters. If styles break, append `?safe-mode=1` to disable it temporarily.

`备份与重置` exports or imports appearance, layout and custom CSS (max 256 KB). Wallpapers must be uploaded again. `重置全部` restores appearance, dashboard layout, navigation and custom CSS to defaults, and cannot be undone. Accounts, messages and connection settings stay in place.

## Developer

- `重新进入`: replay the first-use guide in rehearsal mode without changing the notice record or the password.
- `触发崩溃`: raise a test exception for the page error boundary. `重试` returns to the page.

Both buttons stay visible regardless of environment switches and are meant for interface testing.

## About

This shows the current version, update check and state:

- **Check again** queries the latest release. **Checks disabled** means automatic checks are off.
- In **Update sources**, choose **Auto**, **Direct GitHub** or **Custom mirror**. Auto tries GitHub first, then the other sources in order. Choose **Check availability** to test the connection and **Save sources** to apply your choice.
- For native installs, select **Download update** and then **Restart to update**. Connections drop briefly while the service restarts. Your settings and data stay in place.
- Docker deployments update on the server. Pick the command for your install:
  - For installer-managed deployments, run `nowluma update` to upgrade the script and image together. For a preview release, copy the command with the version number.
  - Compose: set the image in the Compose file to `wsxyt/nowluma:VERSION`, then run `docker compose pull && docker compose up -d`.
  - docker run: run `docker pull wsxyt/nowluma:VERSION`, then recreate the container with its original options.

Keep your existing volumes. See [Docker updates](install-docker.md#upgrade).

`项目与许可` links source, releases, issues and GPLv3. It states that commercial use is allowed and that native and third-party components follow their own licences. The infringement mailbox handles infringement complaints only. Use the appropriate channel for general support, commercial enquiries or privacy requests.

### Privacy and feedback

`隐私与反馈` contains `帮助我们改进体验` (`Help us improve NowLuma`), on by default after you accept the notices. It controls two kinds of reporting:

- **Sentry diagnostics**: the server and console use a random UUID in `config/telemetry-id` to link events from the same deployment. They send sanitised error stacks, filtered runtime logs, metrics, performance traces and sampled profiles. The console also samples session replays and masks text, inputs, media and request bodies. You can open the feedback form yourself, and it does not collect names, email addresses or screenshots. Leave out account details, passwords and message text.
- **PostHog usage analytics**: this reuses the same UUID and sends `instance_started`, app version, environment, platform, deployment mode, selected console actions, and an `instance_heartbeat` every two minutes. The heartbeat carries the number of QQ messages received since the previous one. Reports contain no QQ number or message text. Network services can see the source IP.

Turning the switch off stops both kinds of reporting. Data already received follows the Sentry and PostHog retention settings. To opt out before first startup, set `"telemetryEnabled": false` in `config/runtime.json`. The preference is read when you accept the notices, so reporting stays off. See `PRIVACY.md`.

## Save and restart

| Item                                                | After saving                                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Global config, notifications, log retention         | Applied immediately, normally without a restart                                                |
| WebUI port, bind address, trust proxy, auto-connect | Restart NowLuma                                                                                |
| Desktop entry                                       | Decided by the server's applied gateway capability. A port or address is configuration only    |
| TLS certificate                                     | Restart with the new certificate                                                               |
| Restore service backup                              | Restart                                                                                        |
| Update                                              | Native installs apply changes on restart. Docker applies them when the container is recreated. |
