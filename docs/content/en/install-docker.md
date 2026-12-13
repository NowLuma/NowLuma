---
title: Docker install (Linux)
description: 'Install NowLuma on Linux from a terminal, configure access and ports, and manage updates.'
tutorial: install-docker
---

# Docker install (Linux)

Run the [installer](#installer) in a terminal on your Linux server or NAS. It checks Docker, starts the container, and prints the console URL and initial password.

![Console login after installation](/images/tutorials/login.png)

_Figure: console login page. A new deployment prints its initial password during installation._

## Requirements

- Linux x86_64 (amd64), Bash, curl and `sha256sum`. See the [roadmap](planned.md#platforms) for other platforms.
- Docker Engine and Compose v2. The wizard can install missing components.
- Access to the chosen registry or mirror.

## Installer

Run this in Bash on Linux:

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1')
```

Choose a language. The wizard checks Docker and Compose v2 and keeps your existing mirror settings. If you need Docker, choose the official installer or LinuxMirrors to select a registry mirror. After setup, choose where to install NowLuma.

The wizard uses these setup defaults:

| Prompt                      | Meaning                                              |
| --------------------------- | ---------------------------------------------------- |
| Language                    | `1. 简体中文` or `2. English`                        |
| Installation directory      | Defaults to `$HOME/Nowluma`                          |
| Access                      | Localhost/SSH (recommended, default), LAN, or public |
| Console and QQ desktop port | Default `5099`                                       |
| Bot HTTP port               | Default `3000`                                       |
| Bot WebSocket port          | Default `3001`                                       |
| Timezone                    | For example `Asia/Shanghai`                          |

Press Enter to accept a default. Use three different ports. An existing `deploy/.env` is reused as-is, so its ports, access mode and saved image stay unchanged.

The first install pulls `wsxyt/nowluma:latest` through Docker's configured mirrors. The wizard saves the image digest in `deploy/.env` and reuses it on later runs. To install a specific version, append `--version 2.6.5` or another [Docker Hub tag](https://hub.docker.com/r/wsxyt/nowluma/tags).

Access defaults to Localhost/SSH. Public mode asks for a second confirmation and publishes only the console port. The desktop opens under `/desktop/` on the same address while OneBot ports and the backend VNC stay on loopback. Prepare HTTPS and a firewall before using it, and enable 2FA. For your own remote access, an SSH tunnel is simpler. See [Access and network](access-network.md).

If the first pull fails, the wizard does not write the new deployment. For `proxyconnect` errors, check whether the Docker daemon can reach its configured proxy. If the desired version has no Docker Hub image, run `bash deploy/install.sh --docker` from a complete source checkout.

After startup, the terminal prints the console address. A new deployment also prints the initial password.

The wizard registers `nowluma` for your account. For non-root users, the command goes in `~/.local/bin` by default. If your shell cannot find it, run the `export PATH=…` line printed by the wizard.

## First entry

```bash
nowluma logs
```

Open `http://127.0.0.1:5099`, sign in with the initial password and complete [First run](first-run.md). Then:

1. Click **Open QQ desktop** to reach the graphical QQ inside the container.
2. Sign in inside QQ. You can enable QQ's own auto-login in its settings.
3. In **QQ sessions**, click **Refresh**, select the process and click **Load**.
4. On the first load for that account, **Confirm account connection** opens. Check `我已阅读并确认此账号的接入风险`, then click **Confirm and connect**.
5. Once the account reads **Online**, open **Bot connections**, add an endpoint and paste its address and token into your bot.

The desktop uses your console session, so it needs no separate VNC password. For public access, put the console behind an HTTPS reverse proxy.

## Daily commands

```bash
nowluma
```

With no arguments it shows a numeric menu. You can also run a subcommand directly:

| Command           | Effect                                                                           |
| ----------------- | -------------------------------------------------------------------------------- |
| `nowluma start`   | Start the saved image (or build a source deployment) and wait for health         |
| `nowluma stop`    | Stop the service and keep every volume                                           |
| `nowluma restart` | Stop gracefully and wait for recovery without pulling or building                |
| `nowluma logs`    | Follow the container log                                                         |
| `nowluma doctor`  | Check the container, processes, ports and directories                            |
| `nowluma pull`    | Pull the image saved in `deploy/.env`                                            |
| `nowluma update`  | Upgrade the management script and image together using the latest stable release |

Sign in as the user who installed NowLuma to run `nowluma` from any directory.

## Ports and network

Only host loopback is published by default, which suits local access or an SSH tunnel. For a remote server, create a tunnel from your computer:

```bash
ssh -L 5099:127.0.0.1:5099 -L 3001:127.0.0.1:3001 user@server
```

Keep the tunnel window open, then visit `http://127.0.0.1:5099`.

You can also choose LAN access during installation. The wizard binds `0.0.0.0` and warns that HTTP is unencrypted. Public mode requires explicit confirmation and publishes only the console port. The desktop opens under `/desktop/` on the same address, while OneBot ports 3000/3001 and the backend VNC stay on loopback. Either way, a public entry needs HTTPS and a firewall. See [Access and network](access-network.md).

Whether bot ports are reachable from another machine depends on Compose publishing. In public mode they stay on loopback, so a remote bot needs its own tunnel or controlled network. Each endpoint uses its own access token, separate from the console password.

## Volumes

The Compose project is fixed as `nowluma`, so volume names do not depend on the checkout directory:

| Volume            | Container path  | Content                                                                  |
| ----------------- | --------------- | ------------------------------------------------------------------------ |
| `nowluma_config`  | `/app/config`   | Password/2FA, connections, account confirmations, runtime and appearance |
| `nowluma_data`    | `/app/data`     | Account message store and media                                          |
| `nowluma_logs`    | `/app/logs`     | Runtime logs                                                             |
| `nowluma_qq-home` | `/home/nowluma` | Complete QQ environment, auto-login, credentials and machine ID          |

The app and all QQ clients run as UID/GID 1000. The first client uses `/home/nowluma`, and each additional client stores its profile in the `nowluma_qq-home` volume. Container recreation reuses the machine ID, and `/tmp/nowluma-runtime` remains a temporary runtime directory.

Normal `stop`, `restart` and container recreation reuse these volumes. `docker compose down -v` deletes data, so use it only when you intend to erase everything.

## Desktop and authentication

- The desktop is served at `/desktop/` on the console address. Only the console port is published, and the old 6080 port is no longer used.
- QQ windows share the container desktop, each with its own sign-in and settings.
- Browsers use path-scoped HttpOnly, SameSite=Strict session cookies, which page scripts cannot read. Console tokens and VNC passwords never enter URLs.
- The VNC backend listens only on loopback 5900 and keeps independent authentication. The gateway checks the console session server-side.
- After logout, password change or session expiry, desktop operations stop. WebSocket also checks the request origin (Origin).

A reverse proxy must preserve `/desktop/`, the client Host header, WebSocket upgrade headers and a sufficient read timeout. See [Access and network](access-network.md).

## Run multiple QQ accounts

[Practise with the simulator](multi-qq.md) or follow these steps in your console.

1. On the console's **QQ sessions** page, click **Open another QQ**.
2. Click **Open window** in the new row and scan the code to sign in. Use the pencil icon to name the window, for example “Support” or “Testing”.
3. Return to **QQ sessions**, select the process by QQ number and connect it. Set up [bot connections](qq-connection.md#bot-connections-for-multiple-accounts) for each account.

**Open another QQ** creates a new profile each time. To return to an existing account, find its window: click **Open window** while it runs or **Start again** when it is stopped. **Switch window** in the desktop toolbar cycles through the windows.

Run as many clients as your server can handle. Each window can be stopped on its own, and restarting or recreating the container keeps the running and stopped states. A QQ client that crashes restarts automatically. After repeated failures, click **Retry**.

## Upgrade and removal

### Update the management script and image {#upgrade}

Run the following command on the server or choose `7` in the `nowluma` menu.

```bash
nowluma update
```

After verifying the management script, Docker pulls `wsxyt/nowluma:latest` through your configured mirrors. Once the startup check passes, the updater saves the image digest in `deploy/.env`. Your ports, settings and volumes stay in place.

To select a specific tag, run `nowluma update 2.6.5`. If startup fails, run `nowluma start` to restore the previous image and check `nowluma logs`.

For older installations, run this once as the user who installed NowLuma.

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1') --update
```

### Other deployment methods

- For manual Compose deployments, change the image to `wsxyt/nowluma:VERSION` and run `docker compose pull && docker compose up -d`.
- For `docker run`, run `docker pull wsxyt/nowluma:VERSION` and recreate the container with its original ports, volumes and environment.
- For a source deployment, update the checkout and run `nowluma start`.

A normal `stop` keeps your data. `down -v` deletes all volumes. Check that your [backup](data-backup.md) is readable before removing them.

## Check the deployment {#verification-status}

Run `nowluma doctor` to check the deployment. If startup fails, read `nowluma logs`. See the [roadmap](planned.md#platforms) for supported platforms.

## Troubleshooting

| Symptom                       | Check                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| Image pull fails              | Versioned tag, platform, registry access and the daemon's mirrors                       |
| Console unreachable           | Container health, port conflict, tunnel or LAN publish address                          |
| Desktop unreachable           | Console session, onboarding, proxy Host and WebSocket                                   |
| No QQ process                 | Check the Xvfb and QQ startup logs                                                      |
| Cannot connect                | Native component/architecture, `SYS_PTRACE`, matching users                             |
| Auto-login lost after restart | `nowluma_qq-home` reused, HOME or the XDG config directory not overridden, no `down -v` |
| Files exist but QR required   | QQ server session expired. Verify inside QQ                                             |
| Corrupt configuration         | Find the file named in the error and restore it from a backup                           |
| `nowluma` not found           | Sign in as the user who installed NowLuma and check that `~/.local/bin` is on `PATH`    |

More entry points: [Troubleshooting](troubleshooting.md).
