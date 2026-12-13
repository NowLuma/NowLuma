# Nowluma

<p align="center">
  <img src="assets/readme/hero.svg" alt="Nowluma" width="720" />
</p>

连接 QQ 客户端，提供 OneBot v11 接口，在一个浏览器控制台里管理账号、连接、日志和桌面。

[GitHub 发行页](https://github.com/NowLuma/NowLuma/releases) · [中文文档](https://nowluma.github.io/NowLuma/zh/) · [English docs](https://nowluma.github.io/NowLuma/en/) · [部署指南](deploy/README.md) · [参与开发](CONTRIBUTING.md)

## 开始使用

Linux 的两种安装方式都可以完全在终端完成，不需要浏览器或手动下载发行文件。Windows 使用发行页的单文件 EXE。

| 环境         | 安装方式                                                         | 运行要求                                      |
| ------------ | ---------------------------------------------------------------- | --------------------------------------------- |
| Linux Docker | 在 Bash 终端运行下方一行安装命令                                 | Docker Engine 与 Compose v2，向导可协助安装   |
| Linux Lite   | 在终端下载 Lite 包、核对 `SHA256SUMS`，解压后 `bash launcher.sh` | Node.js `24.22.1`（24.x）或 `>=26.12.1`       |
| Windows x64  | 从发行页下载并双击 `Nowluma.exe`，在浏览器进入控制台             | 已内置运行环境，无需安装 Node、.NET 或 Docker |

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1')
```

向导默认只把控制台发布到本机回环，远程访问用 SSH 隧道；公网模式必须显式选择并确认风险，只发布控制台，机器人端口保持回环。向导本身不需要 root shell，只有 Docker 相关命令按需提权。Docker 安装完成后用 `nowluma` 管理服务；Linux Lite 的终端步骤见[原生安装](https://nowluma.github.io/NowLuma/zh/install-native.html#linux-lite)。

若要从完整源码目录构建，运行 `bash deploy/install.sh --docker`；镜像部署的细节见[部署指南](deploy/README.md)。

默认通过本机或 SSH 隧道访问：控制台与 QQ 桌面 **5099**、机器人 HTTP **3000**、WebSocket **3001**。

1. 打开安装结果中的控制台地址，使用初始密码完成首次设置。
2. 点击 **打开 QQ 桌面**，在 QQ 窗口登录；桌面直接使用控制台会话。
3. 在 **QQ 会话** 中选择进程并加载；第一次为该账号接入时，在 **确认接入账号** 中勾选风险确认，再点 **确认并接入**。
4. 在 **机器人连接** 中为账号添加 HTTP 或 WebSocket 端点，把地址与令牌填进机器人程序。

Windows 启动器可使用本机 QQ；已有可用的 Linux Docker 引擎时，也可选择容器桌面。程序文件位于 `%LOCALAPPDATA%\Nowluma`。当前 EXE 未签名，下载后可用发行页的 `SHA256SUMS` 核对文件。

## 一个控制台，照顾日常操作

- **工作台**：连接工作流、运行读数、可编辑部件与浮动主导航。
- **QQ 会话**：选择进程、接入账号、确认接入风险。Docker 用户点「新开 QQ」即可[同时使用多个账号](https://nowluma.github.io/NowLuma/zh/install-docker.html#多开-qq)。
- **机器人连接**：按账号配置消息行为与 HTTP / WebSocket 端点。
- **运行记录**：实时日志、预设与导出，核对连接结果。
- **调试工具**：接口调用、消息构建和活动记录。
- **偏好设置**：外观、手动显示效果、无障碍、账号安全、通知、存储、服务与更新。

每个 QQ 号单独保存接入确认和风险说明版本。第一次加载或风险说明更新时，在「确认接入账号」中勾选确认；确认后会继续接入。重写内核尚未发布。

界面以稳定纸面组织内容，玻璃用于导航与短操作。动效与完整/磨砂玻璃在首次设置和外观页面分别手动选择，不按帧率自动启停；主题、强调色和现有调色板仍可调整。

发送纯文本 `#nl` 可查看版本、平台和运行时间。在 **机器人连接 → 消息行为** 中可关闭内置状态回复。

在[开始使用](https://nowluma.github.io/NowLuma/zh/index.html#start)选择设备或当前进度，直接打开对应的中英文教程。每章都配有截图和交互式模拟器，可以用示例账号练习登录、多开 QQ 和连接机器人。
控制台和模拟器初始主题跟随系统深色/浅色设置。文档截图也随系统主题切换。

## 运行与数据

```bash
nowluma                     # 数字菜单
nowluma start               # 启动
nowluma restart             # 重启并检查状态
nowluma stop                # 停止，保留数据
nowluma logs                # 查看日志
nowluma doctor              # 部署诊断
nowluma pull                # 拉取已保存版本
nowluma update              # 一次升级管理脚本和镜像，默认使用最新稳定版
nowluma update 2.6.5        # 升级管理脚本并切换到指定版本
```

运行 `nowluma update` 或在菜单选 `7`，管理脚本和 Docker 镜像会一起升级，原配置和数据卷继续使用。[旧版首次升级](deploy/README.md#旧版一键升级)只需执行一次。

在「偏好设置 → 关于」可以复制手动 Compose 和 `docker run` 的更新命令。原生安装可以直接下载更新并重启。

程序设置、消息与媒体、日志分别保存在 `config/`、`data/`、`logs/`。Docker 另外完整保留 QQ 的 `/home/nowluma` 用户目录；升级时同时保留程序数据卷和 QQ HOME 卷。

**重启不要使用 `docker compose down -v`，该命令会删除数据卷。** QQ 自动登录由 QQ 自己管理，过期或要求验证时仍需在 QQ 窗口完成。

桌面通过同源 `/desktop/` 访问，无需输入 VNC 密码，也无需额外开放桌面端口。远程访问、备份与故障恢复见[部署指南](deploy/README.md)。

多开时，每个 QQ 有自己的登录资料和设置。要回到已有账号，在「QQ 会话」里找到对应窗口，点「打开窗口」或「重新启动」。重启容器后，之前停止的窗口仍会保持关闭。

## 使用与许可

Nowluma 是独立的第三方项目，与腾讯及 QQ 无隶属、合作、授权或背书关系。使用 QQ 客户端、账号与第三方服务时，请遵守 QQ 用户协议及适用法律。

软件按现状提供。使用者负责自己的账号、数据与操作；项目不保证自动登录、消息投递或账号不受限制。

源码采用 **GNU 通用公共许可证第 3 版（GPL-3.0-only）**：可自由使用、研究、修改与分发，包括商业用途，无需额外授权；分发时遵守 GPLv3 的源码与许可要求。根目录 [LICENSE](LICENSE) 是 GNU 发布的 GPLv3 标准全文，未作修改。随包的预编译原生组件与第三方组件不属于 GPL 源码，各自条款见 [LICENSING.md](LICENSING.md)；[使用说明](EULA.md)与[隐私说明](PRIVACY.md)分别说明运行边界与数据处理。

确认《使用说明》与《隐私说明》后，诊断与使用统计默认开启。Sentry 与 PostHog 使用同一个保存在 `config/telemetry-id` 的随机安装标识关联同一部署的事件；Sentry 接收脱敏错误、筛选后的运行日志、指标、性能追踪、采样性能分析、遮盖内容的控制台回放和主动提交的反馈；PostHog 接收启动与平台/版本/部署方式、选定操作和每两分钟一次的 QQ 收信量统计，不包含 QQ 号或消息正文。可在「偏好设置 → 关于 → 隐私与反馈 → 帮助我们改进体验」关闭，或首次启动前在 `config/runtime.json` 设置 `"telemetryEnabled": false`。


侵权投诉：**ws675170761@gmail.com**（仅用于侵权投诉；源码与使用问题请通过 GitHub issues 提出，不要附带个人信息）。

本项目参考了 **SnowLuma** 的实现思路。
