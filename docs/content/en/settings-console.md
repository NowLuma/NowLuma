---
title: 'Settings: appearance and account'
description: Ten settings categories, theme and background, manual display effects, accessibility, data format, access password and 2FA.
tutorial: settings-console
---

# Settings: appearance and account

Open `/settings` to adjust the console's look and accessibility, or to manage the access password and two-factor authentication.

![Theme and display choices in Appearance settings](/images/tutorials/settings-appearance.png)

Ten categories use a document-style index, and the active category is stored in `?tab=`, so a link can be shared or bookmarked. The index wraps on narrow screens.

| Category     | Content                                                                             |
| ------------ | ----------------------------------------------------------------------------------- |
| `外观`       | Theme, palette, background, typography, top bar, manual motion/glass, accessibility |
| `数据与格式` | Polling interval, default page, time format                                         |
| `账号安全`   | Access password, 2FA, sign out                                                      |
| `全局配置`   | rkey fallback, video upload connections, music signing                              |
| `存储管理`   | Space usage, log retention, cleanup                                                 |
| `通知`       | Debounce window, notification channels                                              |
| `服务`       | WebUI listener, desktop, TLS, backup, runtime                                       |
| `高级`       | Custom CSS, UI config import/export/reset                                           |
| `开发者`     | Re-enter onboarding, trigger crash                                                  |
| `关于`       | Version, updates, privacy and feedback, licence                                     |

Appearance, data and format changes apply immediately and auto-save. Service settings state whether a restart is required. Runtime categories are covered in [Settings: runtime and services](settings-runtime.md).

## Appearance

### Theme and palette

Choose a palette first. New installations follow the system's light/dark mode. Select **Light** or **Dark** to save your choice to your account. Dark intensity offers true black for OLED in dark mode. Catppuccin palettes have their own light/dark variants.

`导航样式` follows the background, a light panel or the accent colour. `显示密度` is comfortable or compact.

Changes apply immediately, save to the server and sync across devices. When a host manages appearance, a banner says so. Your palette and background stay saved and return when the integration exits.

### Accent

`强调色` colours buttons, links and highlights:

- Pick a preset or click `自定义颜色`.
- `应用范围` is `全局` or `仅导航`. With `仅导航`, the main area keeps the default colour.
- Below about 3:1 contrast, `强调色对比度较低` offers `恢复默认色` or `仍然使用`. The notice appears once per session and keeps your choice.

### Background

`背景` accepts a solid colour, gradient or wallpaper, shown between cards and on the login page. Wallpapers accept PNG / JPEG / WebP up to 5 MB. `遮罩强度` and `背景模糊` improve foreground readability. Removing the wallpaper leaves other appearance settings intact.

### Typography and UI

- `界面字体` and `等宽字体`: the monospace font is used by logs and code. If the browser cannot read local fonts, it reports a permission problem.
- `圆角` and `界面缩放`: scaling helps on high-resolution screens or for vision needs.
- `显示密度`: comfortable or compact.
- `主题微调`: override ten variables individually: page background, foreground, card, primary, muted foreground, border, navigation background, destructive, success and warning. Unset values follow the palette. `全部恢复默认` clears the overrides.

### Top bar

`连接状态`, `主题菜单` and `展示模式` can be hidden independently. The page title, workspace management and sign-out always remain. These switches change display only.

### Context menu

`自定义右键菜单` is on by default. Turning it off restores the browser menu immediately.

### Interaction and accessibility

| Setting        | Effect                                                                          |
| -------------- | ------------------------------------------------------------------------------- |
| `自定义光标`   | Themed adaptive cursor, off by default                                          |
| `动效`         | Manually enable or disable motion. Static glass remains when off                |
| `玻璃材质`     | Manually choose full or frosted glass, and keep that choice                     |
| `减弱动效`     | System or manual accessibility reduction for movement and springs               |
| `高对比模式`   | Strengthens borders and secondary text                                          |
| `显示导航说明` | Shows each destination's purpose in the wide dock, persisted as `sidebarPinned` |

Motion and glass quality are independent. Full glass can be static, and frosted glass can animate.

### Display effects

- **Full glass**: supported Chromium renders background displacement. Labels and focus rings stay unfiltered.
- **Frosted glass**: skips displacement maps while keeping readable frosted edges and your motion choice.
- **Motion**: previews update immediately in first setup and on the Appearance page.

Display preferences sync with the console settings. Legacy automatic quality becomes full glass, and your motion choice and palette stay as they are.

High contrast, system reduced transparency or host-managed appearance switch the interface to solid surfaces. Browsers without background refraction use the frosted surface.

## Data and format

- `轮询间隔`: refresh accounts, processes and system info. It can be paused.
- `默认页面`: where sign-in lands. The options come from the six navigation entries.
- `时制`: 24-hour or 12-hour.

These are UI preferences. They auto-save and apply immediately.

## Account security

The console has one local `admin` account. The password is stored as a scrypt hash in `config/webui.json`, never as plaintext.

- `访问密码` → `修改密码`: enter the current password and the new password twice. Other sessions expire immediately, while the current browser continues with a rotated session.
- `退出登录`: clears the current browser session and leaves other devices signed in.
- For a forgotten password, follow the recovery steps in [First run](first-run.md#forgot-password-or-lost-2fa).

## Two-factor authentication

`双重验证` is off by default. When enabled, sign-in needs the password plus a one-time code.

1. Click `开启 2FA`, then scan the QR with an Authenticator or copy the secret and add it manually.
2. Enter the current access password and the 6-digit code, then click `确认开启`.
3. Save the recovery codes shown. They appear once and sign you in if the Authenticator is lost.

| Action                    | Requirement                                                          |
| ------------------------- | -------------------------------------------------------------------- |
| `重新生成` recovery codes | Current password and a code. Old codes become invalid immediately    |
| Disable 2FA               | Current password plus a code or recovery code. Other sessions expire |
| `使用恢复码` at sign-in   | Each code works once. Hyphens can be omitted                         |

The 2FA row under `账号安全` shows how many recovery codes remain. Store the codes separately from the password.

## Save and apply

| Item                        | Storage                     | Applies                              |
| --------------------------- | --------------------------- | ------------------------------------ |
| Appearance, data and format | Server UI config, auto-save | Immediately, across devices          |
| Password, 2FA               | `config/webui.json`         | Immediately, and old sessions expire |
| UI config import/export     | Manual                      | Reloads the interface after import   |

If saving fails, the interface keeps its current state and shows the reason. Your configuration stays unchanged.
