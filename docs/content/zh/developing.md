---
title: 参与开发
description: NowLuma 的 GPL-3.0-only 许可、仓库结构、本地验证、文档构建、变更边界与发行流程。
tutorial: developing
---

# 参与开发

第一次参与开发？先[准备本地环境](#本地验证)，再从下面的目录表找到要修改的模块。

![开发和排障共用的调试工具页面](/images/tutorials/debug.png)

## 许可

- NowLuma 自有源码采用 **GPL-3.0-only**，可按 GPLv3 使用、研究、修改与分发，包括商业用途。
- 分发修改版时按 GPLv3 提供对应源码与许可文本，不添加额外限制。
- `LICENSE` 是 GNU GPLv3 标准全文。`LICENSING.md` 记录第 7 条链接许可，以及随包原生和第三方组件的独立条款。`EULA.md` 和 `PRIVACY.md` 说明使用方式与隐私，不改变 GPL 权利。
- 侵权投诉发往 `ws675170761@gmail.com`；开发和一般使用问题请使用仓库的问题模板。

## 目录

| 路径                          | 负责                                           |
| ----------------------------- | ---------------------------------------------- |
| `packages/bridge`             | QQ 进程发现、账号识别、原生传输生命周期        |
| `packages/core`               | 账号管理、控制台服务、启动与更新         |
| `packages/onebot`             | 动作、事件转换、账号存储、HTTP/WebSocket 传输  |
| `packages/protocol`           | 数据包解析、身份映射、协议与媒体请求           |
| `packages/common`             | 通用工具，浏览器端按模块导入 |
| `packages/webui`              | React 控制台                                   |
| `packages/runtime`            | 发行脚手架与原始预编译文件                     |
| `packages/sdk` / `mcp` / `ui` | 消费端 API 与工具                              |
| `deploy`                      | Docker、安装、进程管理、数据持久化与启动测试         |
| `tools`                       | 构建、检查、发行与文档脚本                     |

改动共享函数前，先检查调用它的模块和测试。重点关注账号隔离、消息历史、消息 ID（非零有符号 int32），以及退出时正在处理的请求。

## 本地验证

Node 版本见 `.node-version`，pnpm 版本见根目录 `package.json` 的 `packageManager`。

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm run build:all
node tools/check-release-layout.mjs dist
node tools/check-identity.mjs
node --test deploy/docker/healthcheck.test.cjs
```

聚焦测试：

```bash
pnpm --filter @nowluma/<package> test
```

前端包名是 `webui`。原生测试单独运行：

```bash
pnpm test:native
```

验证报告中列出测试平台、所用原生产物和各项结果，注明缺少的环境或文件。

日常开发可以先用模拟器或 Docker 测试。需要连接本机 QQ 时，使用 `pnpm dev`。

## 文档

中英文教程在 `docs/content/{zh,en}`，共用 `docs/content/coverage.json` 中的功能索引。

```bash
pnpm docs:dev          # 同时启动文档与内嵌模拟器
pnpm docs:build:all    # 构建并检查完整站点
pnpm docs:preview     # 预览已构建的站点
node --test tools/docs.test.mjs
```

- 章节链接保持 `/NowLuma/` 基路径；本地用 `pnpm docs:dev` 或 `pnpm docs:preview` 体验交互。
- 改标题时，保留已发布的旧锚点和本章模拟器的正文跳转目标。
- 引用对应语言的真实界面标签；引导定位不依赖翻译文案。

## 变更边界

兼容内核使用随包的六份原生预编译文件。保留其原始字节和必要的套接字 ABI，并遵循 `LICENSING.md` 的原生组件条款。

除非另有书面授权，这六份预编译文件仅可按随包提供的形式作非商业运行。这不限制 GPL 源码的使用或分发。

- 在共享模块里统一修复问题，并检查调用它的页面和测试。
- 先校验输入，再执行写入。失败时返回具体错误，保留用户的原始数据和配置。
- 分别说明配置是否已保存、何时生效，以及哪些值由环境变量指定。
- 上传完成后再发送媒体。写入超时后，先查询结果再决定是否重试。
- HTTP/WS 监听保留绑定、认证、TLS 失败处理和有限缓冲。
- OneBot 动作/目录变化要更新测试、SDK 契约和 MCP 生成目录：`pnpm --filter @nowluma/mcp gen`。
- Proton 转换在测试中使用生产实现，不复制一份测试专用实现。
- 不提交真实密码、账号数据库、令牌、用户 HOME 或未脱敏流量。

## 提交与 PR

- 从 `main` 开功能分支，目标也是当前仓库的 `main`。
- 标题使用 Conventional Commits，例如 `feat(webui): ...`。
- PR 正文包含关联 Issue、变更说明与实际验证命令/结果。
- 列出测试结果和需要补测的平台。
- 用仓库的 Issue 模板反馈问题，附上去掉账号信息的相关日志片段。

## 发行流程

发行由推送到 `main` 的 `vX.Y.Z` tag 触发：

```bash
pnpm bump 2.6.5
# 在 CHANGELOG.md 写入一致的 ## 2.6.5
pnpm release 2.6.5
```

- tag、根与全部 `packages/*/package.json`、CHANGELOG 小节必须一致。
- 工作流先创建草稿，汇总并校验产物后才发布；失败的草稿保持私有。
- `gates` 复用 CI 的 verify、Docker 启动/重建 smoke 与 Windows 检查。
- 产物包括 Linux Lite 归档、Windows 更新归档、未签名 exe、镜像摘要与 `SHA256SUMS`。
- Docker 测试在全新的 HOME 下启动五个 QQ，验证窗口切换、单独启停、异常恢复、账号接入确认、桌面认证和重建后的资料保留。
- 真实账号接入、会话恢复和消息送达与产物检查和容器 smoke 分开记录。

更细的版本、tag 与工作流步骤见 `docs/releasing.md`。
