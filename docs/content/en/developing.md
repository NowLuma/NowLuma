---
title: Development
description: NowLuma's GPL-3.0-only licensing, repository layout, local validation, documentation, change boundaries and release flow.
tutorial: developing
---

# Development

Start with [local setup](#local-validation), then use the table below to find the module you want to change.

![Debug workspace for reproducible action inspection](/images/tutorials/debug.png)

## Licence

- NowLuma's own source is **GPL-3.0-only**. You may use, study, modify and redistribute it, including commercially, under GPLv3.
- When distributing a modified version, provide the corresponding source and licence notices under GPLv3 and add no further restrictions.
- `LICENSE` contains the verbatim GNU GPLv3 text. `LICENSING.md` describes the section 7 linking permission and the separate terms for bundled native and third-party components. `EULA.md` and `PRIVACY.md` describe use and privacy without changing GPL rights.
- Send infringement complaints to `ws675170761@gmail.com`. Use the repository issue templates for development and support questions.

## Layout

| Path                          | Responsibility                                                           |
| ----------------------------- | ------------------------------------------------------------------------ |
| `packages/bridge`             | QQ process discovery, account detection, native transport lifecycle      |
| `packages/core`               | Per-account orchestration, WebUI backend, startup/update assembly        |
| `packages/onebot`             | Actions, event conversion, account storage, HTTP/WebSocket transports    |
| `packages/protocol`           | Packet parsing, identity mapping, protocol/media requests                |
| `packages/common`             | Leaf utilities; browser imports must not pull in Node filesystem modules |
| `packages/webui`              | React console                                                            |
| `packages/runtime`            | Release scaffold and original prebuilt files                             |
| `packages/sdk` / `mcp` / `ui` | Consumer APIs and tools                                                  |
| `deploy`                      | Docker, installation, supervision, persistence and smoke                 |
| `tools`                       | Build, checks, release and documentation scripts                         |

Read every caller and neighbouring test before changing a shared function. Preserve per-account identity, message/media history, signed non-zero int32 message IDs, teardown order and in-flight work.

## Local validation

Use the Node version from `.node-version` and the pnpm version from `packageManager` in the root `package.json`.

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

Focused tests:

```bash
pnpm --filter @nowluma/<package> test
```

The frontend package is `webui`. Native coverage is separate:

```bash
pnpm test:native
```

List the platforms, native artifacts and results in the validation report, noting any missing files or environments.

Use the simulator or Docker tests for everyday development. Run `pnpm dev` to connect to QQ on your computer.

## Documentation

The two guides live in `docs/content/{zh,en}` and share the feature index in `docs/content/coverage.json`.

```bash
pnpm docs:dev          # Start both docs and the embedded simulator
pnpm docs:build:all    # Build and validate the complete site
pnpm docs:preview     # Preview the built site
node --test tools/docs.test.mjs
```

- Keep chapter links valid under `/NowLuma/`; use `pnpm docs:dev` or a built HTTP preview rather than `file://` for interactive features.
- When changing a heading, keep published anchors and the chapter's simulator **Read** targets reachable.
- Quote the actual localized UI labels; keep tutorial targets independent of the language of the label.

## Change boundaries

The compatibility kernel uses the six supplied prebuilds. Retain their original bytes and required socket ABI, and follow the native terms in `LICENSING.md`.

Unless separately authorised in writing, the six supplied prebuilds may only be run as bundled for non-commercial use. This does not restrict use or distribution of GPL-covered source.

- Fix a shared problem once in its owning module; do not duplicate it across callers.
- Parse input separately from effects; validate trust boundaries; retain error details; never turn failure into success.
- Keep desired persisted config distinct from applied runtime config; make environment overrides visible.
- Do not overwrite corrupt credentials/config with defaults or delete durable user data automatically.
- Media sends await validated upload completion; do not retry uncertain writes blindly.
- HTTP/WS listeners retain configured binding, authentication, TLS failure handling and bounded buffering.
- OneBot action/catalog changes update tests, SDK contracts and the generated MCP catalog: `pnpm --filter @nowluma/mcp gen`.
- Proton transformations use the production implementation in tests; do not substitute a test-only duplicate.
- Never commit real passwords, account databases, tokens, user HOME or unredacted traffic.

## PRs

- Branch from `main` and target this repository's `main`.
- Use Conventional Commits, for example `feat(webui): ...`.
- Include the linked issue, change description and actual validation commands/results in the PR body.
- List test results and any platforms that still need testing.
- Use the repository’s issue template. Include relevant log excerpts with personal data removed.

## Release flow

Releases are triggered by a `vX.Y.Z` tag pushed to `main`:

```bash
pnpm bump 2.6.5
# add a matching ## 2.6.5 section to CHANGELOG.md
pnpm release 2.6.5
```

- Tag, root and every `packages/*/package.json`, and the CHANGELOG section must match.
- The workflow creates a draft, gathers and verifies artifacts, and only then publishes; a failed draft stays private.
- `gates` reuses CI verify, Docker start/recreate smoke and Windows checks.
- Artifacts include the Linux Lite archive, Windows update archive, unsigned exe, image digest and `SHA256SUMS`.
- The Docker smoke starts five QQ clients in a fresh HOME and checks window switching, independent stops and starts, crash recovery, account consent, desktop authentication and profile persistence across recreation.
- Record real-account attach, login recovery and message delivery separately from artifact checks and container smoke.

Detailed version, tag and workflow steps are in `docs/releasing.md`.
