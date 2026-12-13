---
title: Bot connections
description: Per-account message behaviour and HTTP or WebSocket endpoints, with tokens, auto-save, live reload and recovery.
tutorial: onebot-config
---

# Bot connections

Open **Bot connections** in the navigation (`/config`). The page heading is **Account connections**. Choose the QQ account, then add the transport your bot uses. Changes save automatically.

![Bot connection configuration for an example account](/images/tutorials/connection.png)

The page describes itself as **Configure connections and message behavior per QQ account. Changes save automatically.** Switching accounts with unsaved edits asks **Discard unsaved changes?** and waits for **Discard and switch**.

## Layout

1. Account strip: connected QQ accounts. Select one to edit. With no account selected, editing is unavailable.
2. Category tabs: **Message behavior**, **HTTP API**, **HTTP push**, **WebSocket listener**, **Reverse WebSocket**.
3. Editor bar: heading, `UIN …`, save status, **Add connection**, **Save now**.
4. Connection list: name, format, token state, address summary, live status and actions.

## Message behaviour

**Message behavior** contains login history, status replies and notification channels.

### Login history sync

**Sync cloud history at login** fills local history for recent conversations at the next sign-in or restart. It fetches up to 3 groups and 3 friends, 20 messages each, with at least 2 seconds between automatic requests. It writes local history only. Events are not replayed and read state does not change.

### Status reply

| Setting                           | Meaning                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| **Enable status reply**           | Replies with version, platform and uptime when triggered. Anyone can trigger it. Turn it off to stop replies |
| **Trigger**                       | Default `#nl`, up to 32 characters. Leading and trailing spaces and case are ignored |
| **Reply cooldown (seconds)**      | The same conversation is not answered again during cooldown. `0` means unlimited |
| **Intercept matching messages**   | Matching messages are not forwarded to the bot. The reply and log entry still happen |

Status reply saves automatically about half a second after you stop typing, like the other message settings.

### Notification opt-in

**Online and offline notifications** starts collapsed and shows **N of M selected**. Expand it to search, toggle channels, or select **Select all** for every enabled channel.

Channels are defined globally under **Settings → Notifications**. This section chooses which channels receive online and offline events for the current account. With no global channels, the page asks you to add one first. With nothing selected, it shows **No channels selected. Expand to choose.**

## Four transports

| Tab                | Purpose                                  | New connection default                          |
| ------------------ | ---------------------------------------- | ----------------------------------------------- |
| **HTTP API**       | Host a local HTTP API for your bot       | `127.0.0.1:3000`, path `/`, optional WebSocket and SSE |
| **HTTP push**      | Push events to an HTTP endpoint          | `http://127.0.0.1:5700`                         |
| **WebSocket listener** | Listen locally for bot connections   | `127.0.0.1:3001`, role `Universal`              |
| **Reverse WebSocket** | Connect to the bot's WebSocket       | `ws://127.0.0.1:8080/ws`, reconnect every 5000 ms |

<span id="example" class="legacy-heading-anchor" aria-hidden="true"></span>

For a local HTTP bot, add an **HTTP API** connection, keep the loopback address, generate a token and save. Enter the address and token in the bot. When the connection shows **Saved and applied**, check [Logs](logs.md) and the bot log for traffic.

## Connection list

Each row shows:

- Name, or **(Unnamed)**. A duplicate name is marked **Duplicate name** and blocks saving.
- **Array** or **CQ codes**, **Includes own messages** or **Excludes own messages**, **Token set** or **No token**.
- Address summary and live state: **Running**, **Check needed**, **Disconnected**, **Failed to apply**, **Disabled**.
- Actions: enable toggle, **Edit**, copy address and delete.

**Failed to apply** means the settings were saved but the live reload failed. Hover over the state to see the latest error and time.

An empty tab shows **No … connections yet** and **Add connection**. Deleting asks **Delete connection …?** and explains that it stops only that connection. Other connections and message history stay.

## Dialog fields

New and edited connections share one dialog, titled **Add …** or **Edit …**.

| Section        | Fields                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| Connection     | **Enabled**, name, **Message format** (**Array** or **CQ codes**)                                                    |
| Authentication | **Access token**, with generate, copy and show or hide                                                               |
| Behavior       | Listener types have **Enable WebSocket** and **Enable SSE**. WebSocket has **Role** (**Universal**, **Event**, **Api**). All connections have **Report own messages** |
| Address        | Host, port and path, or a destination URL. HTTP push adds a timeout and reverse WebSocket adds a reconnect interval |
| Advanced       | WebSocket **Frame limit (bytes)**                                                                                    |

The default host `127.0.0.1` accepts local connections only. Before using `0.0.0.0`, set up a firewall and a strong token. A duplicate name shows **Another connection has this name**. An empty name shows **Enter a name**. While saving, the button reads **Saving…**.

The footer uses **Add connection** for a new connection and **Save connection** for an edit. The dialog closes only after the save succeeds. Any error stays in the dialog.

## Save and apply

| Action                                      | Saved by                       | Result                                                        |
| ------------------------------------------- | ------------------------------ | ------------------------------------------------------------- |
| Change message behavior                     | Auto-save about 500 ms after typing stops | No dialog on success. An error is shown if saving fails      |
| Create, edit, delete, enable or disable a connection | Immediate write       | **Saved and applied** or **Saved. Takes effect at next connection.** |
| **Save now**                                | Immediate submit               | Use it when you do not want to wait for the debounce           |
| Account offline                             | Still saves                    | **Saved. Takes effect at next connection.**                    |

When the account is online, a successful live reload shows **Saved and applied**. A partial reload failure shows **Saved, but reload failed: …**. The server tries to restore the previous endpoints. Read the error, fix it and save again.

## Tokens and addresses

- Copy copies only the connection address, not the token or query parameters. Enter the token separately in the bot.
- Changing a token disconnects bots using the old token. Update the bot settings and reconnect.
- The host, port, path and token must all match, or the bot cannot connect.
- When the endpoint is listening, check the bot log to confirm it connected and receives events.

## Troubleshooting

| Symptom                   | Check                                                      |
| ------------------------- | ---------------------------------------------------------- |
| Bot cannot connect        | The connection is enabled and the address, port, path and token match |
| Row says **Disabled**     | Turn on the row toggle. To pause a connection, use the toggle |
| Row says **Failed to apply** | Read the hover error and Logs, fix the problem and save again |
| A token change dropped the bot | Expected. Update the bot with the new token             |
| Cannot switch accounts    | Answer **Discard unsaved changes?** first                  |
| Tab is empty              | This account has no connection of that type. Select **Add connection** |

Send your bot a message and check [Logs](logs.md) for incoming messages and replies.
