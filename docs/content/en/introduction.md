---
title: What NowLuma is
description: The access layer and console, connection states, save results, per-account connection confirmation, platforms and GPL-3.0-only licensing.
tutorial: introduction
---

# What NowLuma is

NowLuma runs on your device. It finds the QQ client you already use, connects the account to OneBot v11, and gives you a browser console for accounts, connections, logs and the desktop. OneBot v11 is the standard interface between QQ and your bot.

Start with [First run](first-run.md). To see it working first, select **Load simulator** above and follow the lesson.

![Example workspace showing session and connection states](/images/tutorials/overview.png)

## Components

| Part         | Responsibility                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------ |
| Access layer | Find local QQ processes, attach the native component after your confirmation, open the connection |
| Account confirmation | Confirm the bundled access kernel and store the risk acknowledgement for each QQ number  |
| OneBot layer | HTTP and WebSocket endpoints per account, events and actions                                     |
| Console      | Six pages: Dashboard, QQ sessions, Bot connections, Logs, Debug tools, Settings        |
| Desktop      | Use the local QQ window, or open the QQ desktop from a Linux Docker deployment                    |

<span id="what-it-does-not-do" class="legacy-heading-anchor" aria-hidden="true"></span>

Sign in, scan QR codes and complete verification in QQ. Open the console with the access password from [First run](first-run.md#login).

## Three kinds of save result

Different screens save changes in different ways. Check the status message before you restart or reconnect a bot.

| Change                                   | How it is saved                    | When it applies                                                                            |
| ---------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| UI preferences, layout, navigation order | Auto-saved to UI config, debounced | Immediately in this browser and synced to other devices. If sync fails, local state stays  |
| Per-account bot connections              | Dialog or **Save now** writes them | **Saved and applied** after a live reload. Otherwise it applies on the next connection      |
| Service settings                         | **Save** writes them               | Most need a NowLuma restart. The screen says **Saved. Changes apply after restarting NowLuma.** |

After changing an HTTP port, wait for **Saved and applied**, then reconnect the bot to the new address. See [Save and apply](onebot-config.md#save-and-apply) for each status.

## Four “connected” meanings

| Phrase                 | Where                                                     | Meaning                                                          |
| ---------------------- | --------------------------------------------------------- | ---------------------------------------------------------------- |
| Console connected      | Masthead connection state                                 | The browser session is valid and can read the console           |
| Account online         | QQ session card, **Signed-in sessions** widget            | QQ is signed in and its account identity was recognized          |
| Endpoint healthy       | Bot connection summary, **Bot connections** widget        | Listening or connected. Your bot still needs the right address and token |
| Notification delivered | **Notification deliveries** widget                        | Online and offline events reached the selected channels          |

These four describe different layers. When something fails, first decide which layer to check.

## Account confirmation

The first time you press **Load** for a QQ number, the console asks you to confirm the connection. Check the nickname and QQ number, read the risk notice, select **I understand the risks of connecting this account**, then choose **Confirm and connect**. The acknowledgement is stored per QQ number, so a different account asks again. See [QQ sessions](qq-connection.md#choosing-the-access-kernel). For the kernel rewrite, see [Roadmap](planned.md#rewrite-kernel).

## State words

QQ process: **Available**, **Loading**, **Waiting for connection**, **Waiting for sign-in**, **Online**, **Error**, **Disconnected**. After an account is detected but before sign-in, the details show **Account detected, waiting for sign-in**.

Bot endpoint: **Ready**, **Warning**, **Down**, **Failed to apply**, **Disabled**. **Failed to apply** means the settings were saved but the live reload failed. The server tries to restore the previous endpoints.

## Platforms and releases

| Install method                             | Requirements                                        |
| ------------------------------------------ | --------------------------------------------------- |
| [Linux Docker](install-docker.md)          | Linux amd64, Docker Engine and Compose v2, installed from a terminal |
| [Linux Lite](install-native.md#linux-lite) | Linux x64, Node.js `24.22.1` (24.x) or `>=26.12.1`  |
| [Windows x64](install-native.md#windows)   | Unsigned launcher with Node 24 and .NET             |

Install Docker or Linux Lite from a terminal. After a Docker installation, run `nowluma` to open the management menu.

## Data locations

| Content                                                       | Source/release  | Docker volume                       |
| ------------------------------------------------------------- | --------------- | ----------------------------------- |
| Console password, 2FA, connections, confirmations, appearance | `config/`       | `nowluma_config` → `/app/config`    |
| Account message store and media                               | `data/`         | `nowluma_data` → `/app/data`        |
| Runtime logs                                                  | `logs/`         | `nowluma_logs` → `/app/logs`        |
| QQ user environment                                           | controlled by QQ | `nowluma_qq-home` → `/home/nowluma` |

## Licence

The source is **GPL-3.0-only**. You may use, study, modify and redistribute it, including commercially, without extra permission. Distribution must follow the GPLv3 source and notice requirements. `LICENSE` contains the verbatim GNU GPLv3 text.

Bundled prebuilt native components and third-party components follow the terms in `LICENSING.md`. `EULA.md` explains use and `PRIVACY.md` explains data handling. Neither adds licence conditions beyond the GPL, and neither adds a non-commercial restriction.

After you accept the Usage Notice and Privacy Notice, diagnostics and usage reporting are enabled by default. Sentry and PostHog use the same random installation ID in `config/telemetry-id` to link events from one deployment. Sentry receives sanitized errors, selected runtime logs, metrics, performance traces, sampled profiles, console replays with text, inputs and media masked, and feedback you submit. PostHog receives startup information, platform, version, deployment method, selected console actions, and a heartbeat every two minutes with the number of QQ messages received since the previous heartbeat. This data does not include QQ numbers or message text. Turn it off under **Settings → About → Privacy and feedback → Help us improve NowLuma**, or set `"telemetryEnabled": false` in `config/runtime.json` before first start. See `PRIVACY.md` for details.

Once installed, continue with [First run](first-run.md), then connect your first account in [QQ sessions](qq-connection.md).
