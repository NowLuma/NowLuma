---
title: Dashboard
description: Check the status of QQ and your bot, switch accounts, and arrange cards on the dashboard.
tutorial: overview
---

# Dashboard {#workspace}

Start with **Connection overview**. It shows the active QQ account and your next action. Once connected, send the bot a message and check **Logs** for incoming messages and replies.

![Workspace connection workflow and bottom navigation](/images/tutorials/overview.png)

## Page structure

From top to bottom:

1. Masthead: brand, current page title, connection state, theme menu, **Workspace management** and **More actions**.
2. Connection workflow: a fixed region with the connection steps, current QQ and next action.
3. **Runtime and logs**: five reading cards, four content cards and an **All runtime logs** link.
4. Floating navigation: six labelled destinations, the only primary navigation.

## Masthead and workspace management

| Element              | Purpose                                                                       |
| -------------------- | ----------------------------------------------------------------------------- |
| Page title           | The current navigation item, such as **Dashboard**                            |
| Connection state     | **Server online** means the browser has a valid console session               |
| Theme menu           | Choose light, dark or follow system                                           |
| Workspace management | Opens a sheet for navigation, hidden pages, layout editing and update notices |
| More actions `⋯`     | Session menu with **Presentation mode** and **Sign out**                      |

**Sign out** first asks **Sign out?**, then clears the current session token. The next visit asks for the access password again.

You can hide the theme menu, connection state and presentation mode under **Settings → Appearance → Top bar**. The page title, workspace management and sign out always stay.

## Floating navigation

Desktop and mobile share a labelled dock at the bottom. All six destinations keep an icon and name. Wide screens can also show the descriptions:

| Label           | Path         | Description                           |
| --------------- | ------------ | ------------------------------------- |
| Dashboard       | `/`          | Connection overview and server status |
| QQ sessions     | `/processes` | Select and connect to a session       |
| Bot connections | `/config`    | Set up bot connections                |
| Logs            | `/logs`      | Review connection results             |
| Debug tools     | `/debug`     | Test actions and troubleshoot         |
| Settings        | `/settings`  | Appearance, accounts and devices      |

**Settings → Appearance → Show navigation descriptions** turns the descriptions on or off. The choice is saved automatically.

### Rearranging navigation

Select **Workspace management** in the masthead, then **Edit navigation**:

- Drag rows, or use **Move up** and **Move down**.
- Use the eye icon to hide or show an item.
- **Dashboard** and **Settings** stay visible. You can reorder both.
- Hidden pages stay listed under **Hidden pages**, where you can open them.
- Select **Done**. Order and visibility are saved automatically and survive a refresh.

## Connection workflow

The workflow stays at the top of the page. Layout editing cannot move or hide it. It shows three steps: **QQ session** → **Bot connection** → **Logs**. The current step is highlighted, and completed steps show a check.

Below the steps are the **Current QQ session** card and the next action:

- The card shows the nickname or **No session selected**, with **Signed in**, **Unconfirmed** or **Choose a QQ account**, followed by `QQ <UIN>` or `PID <pid>`. With more than one process, **Switch session** appears.
- The prompt says what to do now, adds one hint and offers a primary action. When everything is ready, the action is **Logs** and opens the log page.
- Choose **View connection details** to see each connection and its status for this account.
- **Open QQ desktop** appears next to the action only when the server provides the same-origin desktop.

| Action                           | When                                       | Result                                                               |
| -------------------------------- | ------------------------------------------ | -------------------------------------------------------------------- |
| **Check again**                  | Read failed or the state stayed the same   | Reads processes and sign-in state again                              |
| **I’ve opened QQ**               | No QQ detected                             | Reads the process list again                                         |
| **Select QQ**                    | Multiple QQ processes                      | Opens **Select a QQ session** for one account                        |
| **Retry connection**             | Attach failed                              | Retries the current session                                          |
| **Reconnect**                    | The attached session disconnected          | Reconnects the existing connection without attaching again           |
| **Connect QQ**                   | The current QQ is not connected            | On first connection, checks the account and confirms the risk notice |
| **I’ve signed in; check status** | QQ is loaded but not signed in             | Checks the sign-in state again                                       |
| **Configure bot connections**    | QQ is connected but no endpoint is enabled | Opens Bot connections                                                |
| **View details**                 | Read, attach or endpoint problem           | Opens the error details, which stay available in context             |

If the status could not be read, read the error, then select **Check again**.

## Layout editing

Select **Edit layout**. The button becomes **Done editing**, and **Restore defaults** appears in the page header.

| Action    | Desktop                              | Phone                             |
| --------- | ------------------------------------ | --------------------------------- |
| Move      | Drag cards                           | Drag handles in the single column |
| Resize    | Bottom-right corner                  | Default card height               |
| Add       | **Card library** plus button or drag | Eye icon                          |
| Remove    | Drag back to **Card library**        | Eye icon                          |
| Configure | Gear on the card                     | Inline gear                       |
| Reset     | **Restore defaults**                 | Same button                       |

Desktop uses a free 12-column grid. Cards stay where you place them. The keyboard also works: select a card, use the arrow keys to move it, `Shift` + arrow keys to resize and `Delete` to hide it. Hidden cards can be added again from **Card library**.

Layout, card settings and mobile order save automatically and survive a refresh. If saving fails, the local state stays and **Could not sync the layout** appears. **Restore defaults** resets only the layout, not accounts, connections or data. When every card is hidden, the empty state shows **All workspace cards are hidden** and **Restore default layout**.

## Widgets

| Widget                  | Visible by default | Content                                                                      |
| ----------------------- | ------------------ | ---------------------------------------------------------------------------- |
| Console connection      | Yes                | Whether the console is **Server online**, otherwise the current status       |
| Signed-in sessions      | Yes                | Connected session count, `—` or **Update failed; showing the last data**     |
| QQ processes            | Yes                | QQ process count with connected and unconnected counts, links to QQ sessions |
| Host device             | Yes                | Hostname, OS and architecture                                                |
| Uptime                  | Yes                | System and service process uptime                                            |
| Bot connections         | Yes                | Live endpoint states and filters                                             |
| Runtime activity        | Yes                | Recent warnings and errors                                                   |
| Resource usage          | Yes                | CPU, memory, runtime process, heap and external memory                       |
| QQ sessions             | Yes                | Online account sessions                                                      |
| Note                    | No                 | Local note up to 4000 characters                                             |
| Link card               | No                 | Title and http/https link                                                    |
| Account shortcut        | No                 | Summary for one UIN                                                          |
| Notification deliveries | No                 | Recent online and offline notification deliveries                            |

When a reading fails, a card shows `—` if it has no cached value, or the last value with **Update failed; showing the last data**.

### Configurable widgets

**Runtime activity**, **QQ sessions**, **Resource usage** and **Bot connections** have a gear button:

- Runtime activity: number of entries and log level.
- QQ sessions: sort by recent, UIN or nickname, with a filter.
- Resource usage: choose CPU usage, memory usage or runtime process.
- Bot connections: sort by default, name or issues first, show only endpoints with issues, and filter.

Turning off every Resource usage metric shows all metrics instead of an empty card. Note, Link card and Account shortcut content is edited in layout mode. Link cards accept only http/https.

## Kiosk

- Enter from **More actions → Presentation mode**, or add `?kiosk=1` to the address.
- Exit with `Esc` or the on-screen exit button.
- It hides the masthead, floating navigation and editing controls, which suits a wall display. Sign-in state and permissions stay the same.
- The setting is stored in the browser session. It survives a refresh and ends when the tab closes.

## Mobile

Narrow screens use the same pages and dock, with the overview in one column:

- The masthead keeps the brand, title, theme, workspace management and more actions. The connection state is omitted when space is tight.
- The connection workflow stacks, and its buttons still work.
- Layout editing shows a drag-to-reorder panel, and the mobile order is saved separately.
- Workspace management slides in from the right, with the same navigation editor.

## System banners

| Banner                  | When                                             | Action                                                                |
| ----------------------- | ------------------------------------------------ | --------------------------------------------------------------------- |
| Insecure access         | Non-loopback address without HTTPS               | Use an SSH tunnel or TLS. See [Access and network](access-network.md) |
| Account database status | Preparing, migrating in the background or failed | Wait as prompted or open Logs. States are counted separately          |
| Low integrity           | Windows only, process integrity is low           | Follow the prompt to dismiss temporarily or permanently               |
