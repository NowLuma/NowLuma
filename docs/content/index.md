---
layout: home
title: NowLuma · QQ 机器人控制台
description: 在自己的电脑或服务器上运行 NowLuma，管理多个 QQ 账号，连接 OneBot v11 机器人，查看消息和运行日志。
hero:
  name: NowLuma
  text: QQ 机器人控制台
  tagline: 在自己的电脑或服务器上运行。打开浏览器，就能管理多个 QQ 账号、连接机器人、查看收发记录。
  image:
    light: /images/tutorials/overview.png
    dark: /images/tutorials/overview-dark.png
    alt: NowLuma 工作台上的 QQ 会话、机器人连接和运行记录
  actions:
    - theme: brand
      text: 开始使用 →
      link: /zh/index.html#start
    - theme: alt
      text: 体验控制台
      link: /demo/?tutorial=overview&lang=zh
      target: _self
features:
  - title: 管理多个 QQ
    details: 在 Docker 桌面新开 QQ 窗口，为每个账号单独设置连接。
    link: /zh/multi-qq.html
    linkText: 添加第二个账号
  - title: 接入 OneBot v11
    details: 按机器人框架的要求选择 HTTP 或 WebSocket，填好地址和令牌。
    link: /zh/onebot-config.html
    linkText: 配置机器人连接
  - title: 排查收发问题
    details: 从运行记录找到出错的环节，再到调试工具里试发一条消息。
    link: /zh/troubleshooting.html#机器人连接
    linkText: 机器人没回复？
---

## 直接安装 {#downloads}

**Linux 服务器** · 在终端运行以下命令，按提示安装 Docker 和 NowLuma。

```bash
bash <(curl -qfsSL --proto =https https://nowluma.github.io/NowLuma/install.sh || echo 'exit 1')
```

安装完成后输入 `nowluma` 打开管理菜单。[查看 Docker 安装步骤](/zh/install-docker.html#安装向导)

**桌面电脑** · [Windows x64 启动器](/zh/install-native.html#windows)　/　[Linux Lite 终端安装](/zh/install-native.html#linux-lite)

[浏览全部文档](/zh/index.html)　·　[English guide](/en/index.html#start)　·　[发行记录与校验值](https://github.com/NowLuma/NowLuma/releases)
