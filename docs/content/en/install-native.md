---
title: Native install
description: Install Linux Lite, start the self-contained Windows launcher, or run NowLuma from source.
tutorial: install-native
---

# Native install

If you already use QQ on this computer, choose the [Windows launcher](#windows) or [Linux Lite terminal installation](#linux-lite). For an isolated Linux QQ desktop, see [Docker install](install-docker.md).

![Console login page used after native startup](/images/tutorials/login.png)

_Figure: console login page after a native start._

## Linux Lite

The release is `Nowluma-v<version>-linux-x64-lite.tar.gz`. After extraction the directory contains `launcher.sh`, `index.mjs`, `release.json` and, when provided, a bundled Node.

Requirements:

- Linux x64.
- Node.js `24.22.1` (24.x) or `>=26.12.1`. A bundled Node takes priority.
- A working desktop QQ installation.

Install from a terminal. The block creates `$HOME/Nowluma-2.6.5`, downloads the release and checksums, verifies the archive, extracts it and starts the launcher:

```bash
(
  set -euo pipefail
  version=2.6.5
  archive="Nowluma-v$version-linux-x64-lite.tar.gz"
  base="https://github.com/NowLuma/NowLuma/releases/download/v$version"
  mkdir -m 700 -- "$HOME/Nowluma-$version"
  cd -- "$HOME/Nowluma-$version"
  curl -qfsSL --proto =https --proto-redir =https -O "$base/$archive"
  curl -qfsSL --proto =https --proto-redir =https -O "$base/SHA256SUMS"
  awk -v name="$archive" '$2 == name' SHA256SUMS | sha256sum --check --strict
  tar -xzf "$archive"
  exec bash launcher.sh
)
```

- If verification fails, do not extract or run the archive. Download it again. Systems without `sha256sum` can use `shasum -a 256 -c`.
- Check mirrored downloads against `SHA256SUMS` from the official GitHub release.
- To upgrade, stop the old instance first, then copy `config/`, `data/` and `logs/` into the new directory. QQ keeps its data in its own user directory. Do not extract over an existing installation in place.
- The launcher can also use an executable `node` in the same directory. The Node baseline for a full release is defined by `check-node-version.cjs`.

Install from a source checkout into a release directory:

```bash
bash deploy/install.sh --native --directory /path/to/release
```

Run this command from the source checkout. The Lite archive does not include `deploy/install.sh`.

Program data lives under `config/`, `data/` and `logs/` in the release or working directory. QQ keeps its own data in its user directory, so leave it in place during upgrades. See [Data, backup and updates](data-backup.md).

## Windows

Windows x64 ships as a self-contained `Nowluma.exe`:

- It bundles Node 24 and the .NET self-contained runtime, so Docker, Node and .NET are not required.
- Double-clicking extracts it to `%LOCALAPPDATA%\Nowluma` and opens the console in your browser.
- For a local installation, open QQ on the Windows desktop. To sign in from a browser, select an existing Linux Docker engine for an isolated desktop.
- The launcher is unsigned and may trigger SmartScreen. Verify the release checksum before opening it.
- Closing the window may end the process early. Press Ctrl+C in the console for a clean stop. QQ data and settings stay in place.

Follow [First run](first-run.md), then [connect your account](#first-attach).

## Running from source

For development or troubleshooting, start from the source checkout:

```bash
pnpm install --frozen-lockfile
pnpm run build:all
pnpm start
```

The workspace pins Node `24.22.1` and pnpm `11.25.0`. Do not bypass the version check with an older Node.

For development commands and testing with an actual account, see [Local validation](developing.md#local-validation).

## First attach

1. Open and sign in to desktop QQ.
2. Open the NowLuma console and go to **QQ sessions**.
3. Click **Refresh**, select the process and click **Load**.
4. On the first attach for that account, **Confirm account connection** opens. Check `我已阅读并确认此账号的接入风险` and **Confirm and connect** becomes available.
5. Once the status reads **Online**, add an endpoint in **Bot connections**.

To automate later attaches, see [the service listener settings](settings-runtime.md#webui-listener).

## Desktop and permissions

- Linux native mode attaches to the same user's QQ process. If permission fails, read the log and adjust the user or permissions as prompted. Do not use `chmod 777` instead of fixing permissions.
- Windows may show an integrity-level notice. Follow the UI and keep the system isolation settings.
- For remote access, use an SSH tunnel or HTTPS. See [Access and network](access-network.md).

<span id="limits-and-verification" class="legacy-heading-anchor" aria-hidden="true"></span>

For outstanding platform checks, see [Roadmap](planned.md#platforms).
