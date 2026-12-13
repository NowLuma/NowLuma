---
title: 原生安装
description: 安装 Linux Lite、运行 Windows 自包含启动器，或从源码运行 NowLuma。
tutorial: install-native
---

# 原生安装

如果已经在电脑上登录了 QQ，直接选择 [Windows 启动器](#windows) 或 [Linux Lite 终端安装](#linux-lite)。需要隔离的 Linux QQ 桌面时，选 [Docker 安装](install-docker.md)。

![原生启动后使用的控制台登录页](/images/tutorials/login.png)

_图：原生启动后的控制台登录页。_

## Linux Lite

发行包是 `Nowluma-v<version>-linux-x64-lite.tar.gz`。解压后的目录包含 `launcher.sh`、`index.mjs`、`release.json`，以及随包提供的 Node。

要求：

- Linux x64。
- Node.js `24.22.1`（24.x）或 `>=26.12.1`。有随包 Node 时优先使用随包版本。
- 已安装并可登录的桌面 QQ。

在终端安装。整段命令会新建 `$HOME/Nowluma-2.6.5`，下载发行包与校验值，校验后解压并启动：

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

- 校验失败时，不要解压或运行。重新下载后再试。没有 `sha256sum` 的发行版可用 `shasum -a 256 -c`。
- 从镜像站下载时，用官方 GitHub 发行页的 `SHA256SUMS` 核对安装包。
- 升级时先停止旧实例，再把 `config/`、`data/`、`logs/` 复制到新目录。QQ 数据留在 QQ 自己的目录。不要把发行包就地解压到原安装目录。
- 启动器也可以使用同目录的可执行 `node`。完整发行包的 Node 基线以 `check-node-version.cjs` 为准。

从源码目录安装到指定发行目录：

```bash
bash deploy/install.sh --native --directory /解压后的发行目录
```

在源码目录执行这条命令。Lite 包不包含 `deploy/install.sh`。

程序数据在发行目录或服务工作目录下的 `config/`、`data/`、`logs/`。QQ 的数据由 QQ 保存在它的用户目录，升级时不要搬动或删除。详见[数据、备份与更新](data-backup.md)。

## Windows

Windows x64 的发行包是自包含的 `Nowluma.exe`：

- 启动器已包含 Node 24 和 .NET 运行环境。
- 双击后解压到 `%LOCALAPPDATA%\Nowluma`，并在浏览器打开控制台。
- 选择本机运行时，直接打开 Windows 桌面上的 QQ。要在浏览器里登录 QQ，可选择已有的 Linux Docker 引擎启动隔离桌面。
- 启动器未签名，可能触发 SmartScreen。打开前核对发行文件的校验值。
- 关闭窗口可能提前结束进程。在控制台按 Ctrl+C 可以正常停止。QQ 用户数据与设置保持不变。

启动后按[首次启动](first-run.md)设置控制台，再[接入账号](#首次接入)。

## 源码运行

开发或排障时，可以直接从源码启动：

```bash
pnpm install --frozen-lockfile
pnpm run build:all
pnpm start
```

请使用 Node `24.22.1` 和 pnpm `11.25.0`。

开发命令与实际账号验证见[本地验证](developing.md#本地验证)。

## 首次接入

1. 在桌面打开并登录 QQ。
2. 打开 NowLuma 控制台，进入「QQ 会话」。
3. 点「刷新」，选中进程，点「加载」。
4. 第一次接入该账号时，「确认接入账号」打开。勾选「我已阅读并确认此账号的接入风险」，「确认并接入」变为可用。
5. 状态到「已在线」后，去「机器人连接」添加端点。

要在之后自动接入已确认的账号，见[服务监听设置](settings-runtime.md#服务监听)。

## 桌面与权限

- Linux 原生方式需要附加到同一用户的 QQ 进程。权限不足时看运行记录，按提示调整用户或权限。不要用 `chmod 777` 代替权限修复。
- Windows 可能显示完整性级别提示。按界面说明处理，保留系统的隔离设置。
- 远程访问建议用 SSH 隧道或 HTTPS，见[访问方式与网络](access-network.md)。

<span id="限制与验证状态" class="legacy-heading-anchor" aria-hidden="true"></span>

其他平台的支持计划见[路线图](planned.md#平台)。
