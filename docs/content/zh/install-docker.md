---
title: Docker 安装（Linux）
description: 在 Linux 终端安装 Docker 版，用 nowluma 命令管理服务、配置端口和更新镜像。
tutorial: install-docker
---

# Docker 安装（Linux）

在 Linux 服务器或 NAS 的终端运行[安装命令](#安装向导)。向导会检查 Docker、启动容器，并在终端显示控制台地址和初始密码。

![安装完成后使用的控制台登录页](/images/tutorials/login.png)

_图：控制台登录页。新部署的初始密码由安装输出给出。_

## 准备

- Linux x86_64（amd64）、Bash、curl 和 `sha256sum`。其他平台见[路线图](planned.md#平台)。
- Docker Engine 和 Compose v2。缺少时，向导可以协助安装。
- 能访问所选镜像仓库或镜像源。

## 安装向导

在 Linux 的 Bash 终端运行：

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1')
```

选好语言后，向导会检查 Docker 和 Compose v2。已有 Docker 会沿用当前的镜像源。首次安装 Docker 时，可以选官方脚本，也可以用 LinuxMirrors 选择镜像源。按提示确认后，向导会继续安装，随后让你选择 NowLuma 的安装目录。

这些是向导中的设置与默认值：

| 提示                      | 说明                                                 |
| ------------------------- | ---------------------------------------------------- |
| 语言                      | `1. 简体中文` 或 `2. English`                        |
| 安装目录                  | 默认 `$HOME/Nowluma`                                 |
| 访问方式                  | 本机/SSH（推荐，默认）、局域网或公网，公网需再次确认 |
| 控制台与 QQ 桌面端口      | 默认 `5099`                                          |
| 机器人 HTTP 接口端口      | 默认 `3000`                                          |
| 机器人 WebSocket 接口端口 | 默认 `3001`                                          |
| 时区                      | 例如 `Asia/Shanghai`                                 |

按回车接受默认值。三个端口要各不相同。已有的 `deploy/.env` 会原样复用，端口、访问方式与已保存的镜像版本保持不变。

首次安装拉取 `wsxyt/nowluma:latest`，使用 Docker 已配置的镜像源。向导把实际镜像摘要写入 `deploy/.env`，重跑时沿用。要安装指定版本，在命令末尾加 `--version 2.6.5`，可选标签见 [Docker Hub](https://hub.docker.com/r/wsxyt/nowluma/tags)。

访问方式默认「本机/SSH」。公网模式需要再次确认，只发布控制台端口，桌面通过同一地址的 `/desktop/` 访问，OneBot 端口与后台 VNC 留在回环。使用前准备好 HTTPS 与防火墙，并建议开启双重验证。自己远程访问时，SSH 隧道更简单，见[访问方式与网络](access-network.md)。

首次拉取失败时，向导不写入新部署。遇到 `proxyconnect`，先检查部署机的 Docker daemon 代理是否可达。目标版本没有 Docker Hub 镜像时，从完整源码目录运行 `bash deploy/install.sh --docker`。

安装成功后，终端显示控制台地址。新部署还会显示初始密码。

向导会为当前用户注册 `nowluma` 命令。普通用户的命令默认装在 `~/.local/bin`。如果终端提示找不到命令，复制向导输出的 `export PATH=…` 在当前终端执行即可。

## 首次进入

```bash
nowluma logs
```

打开 `http://127.0.0.1:5099`，用初始密码登录，按[首次启动](first-run.md)完成说明阅读和改密。然后：

1. 点「打开 QQ 桌面」进入容器内的图形 QQ。
2. 在 QQ 窗口扫码或密码登录。可以在 QQ 自己的设置里勾选自动登录。
3. 回到「QQ 会话」，点「刷新」，选中进程并点「加载」。
4. 第一次加载该账号时，「确认接入账号」打开。勾选「我已阅读并确认此账号的接入风险」，再点「确认并接入」。
5. 账号显示「已在线」后，到「机器人连接」添加端点，把地址与令牌填进机器人程序。

登录控制台后即可打开 QQ 桌面。公网访问时，把控制台放在 HTTPS 反向代理后。

## 日常命令

```bash
nowluma
```

不带参数运行会显示数字菜单，也可以直接给子命令：

| 命令              | 作用                                               |
| ----------------- | -------------------------------------------------- |
| `nowluma start`   | 用已保存的镜像启动并等待健康检查（源码部署则构建） |
| `nowluma stop`    | 停止服务，保留全部数据卷                           |
| `nowluma restart` | 正常结束进程并等待恢复，不拉取或构建               |
| `nowluma logs`    | 跟踪容器日志                                       |
| `nowluma doctor`  | 检查容器、进程、端口与目录                         |
| `nowluma pull`    | 只拉取 `deploy/.env` 中已保存的镜像                |
| `nowluma update`  | 一次升级管理脚本和镜像，默认使用最新稳定版         |

用原安装用户登录服务器，就能在任意目录运行 `nowluma`。

## 端口与网络

默认只发布到宿主机回环地址，适合本机访问或 SSH 隧道。远程服务器推荐在自己的电脑建立隧道：

```bash
ssh -L 5099:127.0.0.1:5099 -L 3001:127.0.0.1:3001 用户名@服务器地址
```

保持隧道窗口打开，再访问本机 `http://127.0.0.1:5099`。

安装时也可以选择局域网。向导会绑定 `0.0.0.0`，并提示 HTTP 未加密。公网模式必须显式确认，只发布控制台端口。桌面也在这个地址的 `/desktop/` 下提供，OneBot 的 3000/3001 与后台 VNC 仍在回环。无论哪种方式，公网入口都要有 HTTPS 和防火墙，详见[访问方式与网络](access-network.md)。

机器人端口能否从其他机器访问，取决于 Compose 的发布地址。公网模式下它们仍在回环，远程机器人需要自己的隧道或受控网络。每个端点使用独立的访问令牌，与控制台密码分开。

## 数据卷

Compose 项目名固定为 `nowluma`，卷名不随源码目录变化：

| 卷                | 容器目录        | 内容                                           |
| ----------------- | --------------- | ---------------------------------------------- |
| `nowluma_config`  | `/app/config`   | 控制台密码/2FA、连接、接入确认、运行与外观设置 |
| `nowluma_data`    | `/app/data`     | 账号消息库与媒体                               |
| `nowluma_logs`    | `/app/logs`     | 运行日志                                       |
| `nowluma_qq-home` | `/home/nowluma` | QQ 完整用户环境、自动登录设置、凭据与机器 ID   |

程序和所有 QQ 客户端固定以 UID/GID 1000 运行。首个 QQ 使用 `/home/nowluma`，新增窗口的数据各自保存在 `nowluma_qq-home` 卷内。容器重建后复用机器 ID，临时运行目录仍是 `/tmp/nowluma-runtime`。

普通 `stop`、`restart` 和重新创建容器都会复用这些卷。`docker compose down -v` 会删除数据，只在明确要清空一切时使用。

## 桌面与认证

- 桌面和控制台共用地址，入口是 `/desktop/`。只发布控制台一个管理端口，旧的 6080 不再使用。
- 所有 QQ 窗口共用容器的虚拟桌面，各自保留登录和配置。
- 浏览器使用限定路径的 HttpOnly、SameSite=Strict 会话 Cookie，页面脚本读不到它。控制台令牌和 VNC 密码不进入 URL。
- 后台 VNC 只监听回环 5900，并保留独立认证。网关在服务器侧校验会话。
- 退出、改密或会话过期后，桌面操作停止。WebSocket 还会校验请求来源（Origin）。

反向代理要保留 `/desktop/` 路径、客户端请求的 Host、WebSocket 升级头和足够的读超时。示例见[访问方式与网络](access-network.md)。

## 多开 QQ

[用模拟器试试多开](multi-qq.md)，或在自己的控制台按下面的步骤操作。

1. 在控制台打开「QQ 会话」，点「新开 QQ」。
2. 在新增的一行点「打开窗口」，扫码登录另一个账号。点铅笔图标可以把窗口改名为「客服」或「测试」。
3. 回到「QQ 会话」，按 QQ 号选中进程并接入。各账号分别配置[机器人连接](qq-connection.md#多账号连接)。

「新开 QQ」每次创建一份新资料。要回到已有账号，找到对应窗口：运行中点「打开窗口」，已停止点「重新启动」。桌面顶栏的「切换窗口」可以依次切换。

按服务器资源决定开几个 QQ。每个窗口可以单独停止，重启或重建容器后保持原来的启停状态。QQ 异常退出时会自动恢复，连续失败后点「重试」。

## 升级与卸载

### 更新管理脚本和镜像 {#upgrade}

在服务器上运行下面的命令，或者在 `nowluma` 菜单里选 `7`。

```bash
nowluma update
```

管理脚本校验通过后，Docker 会通过已配置的镜像源拉取 `wsxyt/nowluma:latest`。启动检查通过后，新镜像摘要会写入 `deploy/.env`。原端口、配置和数据卷继续使用。

指定版本时运行 `nowluma update 2.6.5`。如果启动失败，用 `nowluma start` 恢复原镜像，再查看 `nowluma logs`。

旧版用户用原安装账号执行一次即可。

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1') --update
```

### 其他部署方式

- 手动 Compose 部署将镜像改为 `wsxyt/nowluma:VERSION`，再运行 `docker compose pull && docker compose up -d`。
- 手动 `docker run` 部署先运行 `docker pull wsxyt/nowluma:VERSION`，再用原端口、卷和环境变量重建容器。
- 源码部署更新源码后运行 `nowluma start`。

普通 `stop` 会保留数据。`down -v` 会删除所有数据卷，彻底卸载前请确认[备份](data-backup.md#备份)可用。

## 检查运行状态 {#自动化验证现状}

运行 `nowluma doctor` 检查部署。启动失败时，运行 `nowluma logs` 查看原因。支持的平台见[路线图](planned.md#平台)。

## 排障

| 现象                 | 检查                                                                           |
| -------------------- | ------------------------------------------------------------------------------ |
| 镜像拉取失败         | 确认版本标签、架构、镜像仓库访问与 daemon 镜像源                               |
| 控制台打不开         | 容器健康、端口冲突、隧道或局域网发布地址                                       |
| 桌面打不开           | 控制台会话、首次改密与说明确认、反向代理的 Host 与 WebSocket                   |
| 没有 QQ 进程         | 查看 Xvfb 与 QQ 启动日志                                                       |
| 无法接入             | 原生组件与架构、`SYS_PTRACE`、QQ 与程序用户是否一致                            |
| 重启后自动登录消失   | `nowluma_qq-home` 是否复用、HOME 或 XDG 配置目录是否被覆盖、是否用了 `down -v` |
| 文件都在但仍要扫码   | QQ 服务端会话失效，需要在 QQ 窗口验证                                          |
| 配置损坏             | 按错误中的路径找到原文件，从备份恢复                                           |
| `nowluma` 命令不存在 | 用原安装用户登录，检查 `~/.local/bin` 是否在 `PATH` 中                         |

更多入口见[排障与失败恢复](troubleshooting.md)。
