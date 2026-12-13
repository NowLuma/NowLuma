---
title: QQ sessions
description: Find local QQ clients, confirm each QQ number, load and unload accounts, refresh the connection, open the desktop and run another QQ in Docker.
tutorial: qq-connection
---

# QQ sessions

Open **QQ sessions** (`/processes`) to find running QQ clients and connect one. The first connection asks you to confirm the account risk. After that you can refresh the connection, unload the account or open the desktop. To practise, select **Load simulator** above and follow the confirmation and connection steps.

![QQ session page with the identified example process](/images/tutorials/qq-session.png)

![Account connection confirmation before the risk acknowledgement](/images/tutorials/account-kernel.png)

## Page structure

| Area         | Content                                                                    |
| ------------ | -------------------------------------------------------------------------- |
| Header       | **Refresh**. Docker also shows **Open QQ desktop**                         |
| QQ windows   | In Docker: **Open another QQ**, rename, open, stop or start a window again |
| Sort         | **PID**, **Name**, **Status**. Hidden when there is only one process       |
| Process list | Avatar or placeholder, name, state badge, `PID … · QQ …`, path and error   |
| Details      | Process, account, load status, session connection, optional path and error |
| Actions      | **Load** or **Unload**, plus **Refresh connection** when relevant          |

On a wide screen the list and details sit side by side. On a narrow screen, select a process first. Sort order is saved, and every action applies only to the selected PID.

## Process states

| State                  | Meaning                              | Action                           |
| ---------------------- | ------------------------------------ | -------------------------------- |
| Available              | QQ main process found, not connected | **Load**                         |
| Loading                | The native component is attaching    | Wait                             |
| Waiting for connection | Attached, connection not open        | **Refresh connection** if needed |
| Waiting for sign-in    | Connection open, QQ not signed in    | Sign in inside QQ                |
| Online                 | Signed in and QQ number recognized   | Configure bot connections        |
| Error                  | Attach or connection failed          | Read the error, retry or refresh |
| Disconnected           | The previous connection dropped      | **Refresh connection**           |

The **Refresh connection** tooltip reads **Refresh connection status or reconnect**. It reuses this account's confirmation and reconnects an existing connection.

## Step 1: make QQ appear

In Docker, choose **Open QQ desktop** and sign in from the browser. On Windows or Linux Lite, open QQ on the computer running NowLuma.

Select **Refresh** to read the process list again. If it stays empty, the page shows **No eligible QQ process detected** and **Start QQ, then refresh**.

## Attaching an account

1. Select the process in the list.
2. Select **Load** to start attaching it.
3. On the first **Load** for a signed-in account, check and confirm the risk in **Confirm account connection**. If the details say **Account detected, waiting for sign-in**, sign in inside QQ first, then select **Load** again.
4. The state moves through **Loading** → **Waiting for connection** → **Waiting for sign-in** → **Online**. If it stays at **Waiting for sign-in**, finish the QR or password sign-in in QQ, then select **Refresh**.

Expected result: the details show `PID … · QQ <UIN>`, load status **NowLuma loaded**, and session connection **Connected**.

### Confirm the account connection {#choosing-the-access-kernel}

Check the nickname and QQ number. Read the risk notice, select **I understand the risks of connecting this account**, then choose **Confirm and connect**.

If saving fails, follow the message in the dialog and try again.

The notice covers account, data security and legal risks. Confirmation stores the acknowledgement for that QQ number and the current notice version in `config/kernel-selections.json`. Other accounts keep their own records.

While the console is detecting the account or waiting for confirmation, select **Cancel connection**, or **Stop connection** when it appears. A save request that already started finishes first. Select **Load** to start again.

### After confirmation {#saving-is-not-attaching}

Confirmation saves the acknowledgement and continues connecting automatically.

With **Automatically connect to running QQ sessions** enabled, an account with a current acknowledgement connects automatically once QQ is signed in and its UIN is recognized.

If you cancel confirmation, saving fails or the process changes before the save finishes, return to QQ sessions and select **Load** again.

### Account identity changes

- Sign in inside the QQ window, wait for the console to recognize the QQ number, then select **Load** and confirm.
- After switching accounts in QQ, select **Load** and confirm the risks for the new QQ number.
- If the local account and channel account differ, the process details show the attach error.
- Auto-connect, refresh connection and command-line startup all check the acknowledgement for the current QQ number.

## Unload

Select **Unload**, then confirm **Unload NowLuma?**. Unloading disconnects the current process and can close the session. Account data and connection settings stay in place.

**The PID stays manually stopped.** Select **Load** to connect it again. A process that exits and starts again is a new session.

Expected result: the state returns to **Available** and the details show **Not loaded**. If unload fails, restart QQ as prompted.

## Refresh the connection {#refresh-the-pipe}

For a connected process marked **Disconnected**, select **Refresh connection** to reconnect the account. It reuses this account's confirmation.

If it still stays at **Waiting for connection**, read the error and [Logs](logs.md). Linux Docker usually needs `SYS_PTRACE`. Windows may report an integrity-level warning.

## Empty states and errors

| Symptom        | UI                                                       | Action                                                   |
| -------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| No process     | **No eligible QQ process detected**                      | Open and sign in to QQ, then **Refresh**                 |
| Read failed    | Error panel and **Retry**                                | Fix the service or permission, then retry                |
| Stale data     | **Showing the last successfully loaded process status.** | Resolve the read error and refresh for the current state |
| Selection lost | **Process … is no longer listed**                        | Select the target process again                          |
| Attach failed  | Error line and **Retry connection**                      | Fix the permission, sign-in or component issue           |

## Open QQ desktop

**Open QQ desktop** lets you use QQ in the browser. The entry uses the same-origin `/desktop/` and appears only when the Linux server has an active desktop gateway, regardless of the browser platform. A configured VNC address alone keeps it hidden.

Sign in to the console to access the QQ desktop. See [Desktop authentication](access-network.md#desktop-authentication) for the gateway and [QQ persistence](data-backup.md#qq-persistence-and-manual-verification) for sign-in after a restart.

## Open another QQ {#multiple-qq}

A Docker deployment can run another QQ on the same desktop and give the second account its own connections.

1. In **QQ windows**, select **Open another QQ**.
2. Wait for the new window in the list, then select **Open window**.
3. Sign in with the second account. In the simulator, select **Simulate scan**.
4. Back in the process list, select the new process by its QQ number and choose **Load**.
5. On the first connection, check the account, acknowledge the risks and choose **Confirm and connect**. When the state reaches **Online**, open **Bot connections** and set up this account separately.

Use the pencil icon in the window row to rename it. **Stop** quits QQ in that window, and **Start again** restarts it. These actions affect only that window. For the full walkthrough, see [Multiple QQ accounts](multi-qq.md).

### Bot connections for multiple accounts

Set up each QQ number separately in **Bot connections**. When several accounts provide HTTP or WebSocket listeners, give each account a different port and publish the ports in Compose as needed. See [Multiple QQ accounts](multi-qq.md) for the window operations.

## Save and restart

| Action                                       | Persisted?                                      | When it applies                                                                     |
| -------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| Load and unload                              | No                                              | Immediately                                                                         |
| Account connection confirmation              | Yes, per UIN in `config/kernel-selections.json` | On future connections for that account                                              |
| Automatically connect to running QQ sessions | Yes, service setting                            | After a NowLuma restart, a confirmed account connects once QQ sign-in is recognized |
| Sort order                                   | Yes, page preference                            | Immediately                                                                         |
| Open QQ desktop                              | No                                              | Current session                                                                     |

## Troubleshooting

- **No QQ listed**: Confirm QQ runs on the same machine or container. Docker needs `/proc` and `SYS_PTRACE`. Check the log if permissions are missing.
- **Stuck loading**: Check that the native component is executable and matches the platform. Wait for the error instead of selecting **Load** repeatedly.
- **Stuck at Waiting for connection**: Select **Refresh connection**. If it still fails, check ports, permissions and the log.
- **Stuck at Waiting for sign-in**: Finish signing in inside QQ, then refresh the state.
- **It did not return after unload**: That is the manual stop. Select **Load** to connect again.
- **Online but the bot receives no messages**: Check the endpoint and token in [Bot connections](onebot-config.md).
- **The confirmation dialog does not open**: No QQ number has been recognized. Sign in inside QQ, then select **Load** again.
- **A new account asks for confirmation**: Confirmation is stored per UIN, so each account needs its own record.
