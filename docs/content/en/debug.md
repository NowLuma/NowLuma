---
title: Debug tools
description: Test OneBot actions, compose messages, watch live activity and browse the API reference.
tutorial: debug
---

# Debug tools

Open **Debug tools** in the navigation (`/debug`). The page heading is **Developer tools**. Choose an account and action to test OneBot calls, or watch live events.

![Debug action, account and parameter controls](/images/tutorials/debug.png)

The header reads **Select an account and action, build a message and see the result.** It also shows **N accounts · N actions**.

## Four workspaces

| Tab             | Purpose                                                              |
| --------------- | -------------------------------------------------------------------- |
| **Action tester** | Choose an account and action, fill in parameters and run. Streaming and history are supported |
| **Send message**  | Choose a group or friend, compose OneBot segments and send          |
| **Activity**      | Live events and calls, with pause, export and search                |
| **API reference** | Browse signatures, parameters, constraints and returns. **Try action** opens the tester |

The first three stay mounted when you switch tabs, so drafts, messages and the live feed survive a quick look elsewhere. The large API reference loads when opened.

## Action tester

1. Choose an **Account** and an **Action**. The action field is searchable.
2. Fill **Request parameters**. Switch between **Form** and JSON. An action with no parameters says **This action takes no parameters.**
3. Read the badges: **Read-only**, **Has side effects**, **Streaming**. Calls with side effects take effect for real.
4. Select **Run action**. A streaming call can be stopped with **Cancel**.

The result area shows **Response body**, or **Stream frames** with a frame count. An error shows its reason. **History** keeps calls from this session so you can replay them. **Clear** clears only the history, not the server.

Validation blocks malformed input: **Invalid parameter JSON**, **Parameters must be a JSON object**, **Select an account**, **Select or enter an action name**.

Upload actions can also be found in **API reference** and run from **Action tester**. Check the account and target before uploading. If an upload fails, check the account and target before retrying.

<span id="safety-boundaries" class="legacy-heading-anchor" aria-hidden="true"></span>

**Destructive actions** such as delete or recall open **Confirm destructive action**. Calls marked **Has side effects**, including sending a message, can submit as soon as you select **Run action**. Check the account and target first. When an action's purpose is unclear, start with a read-only one.

**In the simulator**, follow the lesson to call `send_private_msg` for the sample account, then pass its `message_id` to `get_msg` and retrieve the same record. The response body should contain that message.

## Send message

- Choose an **Account** and a **Recipient** type: **Group chat** or **Private chat**.
- Compose **Message content** from OneBot segments. **Message preview** shows the actual structure.
- A merged forward contains only forward nodes. Put other segments inside a forward node, or the page explains the error.
- Select **Send message**. With forward nodes, the button reads **Send merged forward**.
- **Send failed** shows the error. **Request completed** means the request was processed. To confirm delivery, check the conversation on the receiving side.

An empty message, missing account or missing recipient is rejected with a reason.

## Live activity

Shows **Action** and **Event** entries.

| Control           | Effect                                                        |
| ----------------- | ------------------------------------------------------------- |
| State             | **Connected**, **Reconnecting** or **Disconnected**. A deliberate pause reads **Paused** |
| Pause / resume    | Stops UI updates. The server keeps running                    |
| **Export JSON**   | Exports the current activity                                  |
| Clear             | Clears the current view                                       |
| Search            | Filters by type, account or content. Type can be **All**, **Event** or **Action** |

**Dropped N events because the client was too slow** reports lost events. Redact account, message and path data before sharing activity or an export.

## API reference

Browse actions by category, or search by name, summary or alias. Each action shows:

- **Read-only**, **Has side effects** or **Streaming**, plus any aliases.
- A parameter table with parameter, type, required, description, default and constraints.
- Return information.

**Try action** carries the action name to **Action tester** and switches tabs. It does not run the action. The catalog comes from the debug action definitions and follows the available actions.

After testing, open [Logs](logs.md) to see the result, or return to [Connection overview](overview.md) to continue checking the connection.
