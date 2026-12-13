---
title: Multiple QQ accounts
description: Open another QQ window in Docker, connect a second account and manage the two windows independently.
tutorial: multi-qq
---

# Multiple QQ accounts

The simulator starts with one account online. Add another from **QQ sessions**, then give each account its own bot connection.

## Open another window {#launch}

Go to **QQ sessions → QQ windows → Open another QQ**. Wait for **QQ 2** to appear as **Running**.

These window controls are part of the Docker desktop. On Windows or Linux Lite, open another QQ window on your desktop, sign in, then return to the process list and choose **Refresh**. Continue with [Connect the account](#connect).

![Two QQ windows and their accounts in the session list](/images/tutorials/multi-qq.png)

## Sign in {#sign-in}

Choose **Open window** next to **QQ 2**. Sign in with the second account, then find its QQ number in the process list.

In the simulator, choose **Simulate scan** to sign in as **10003**. The first account, **10001**, stays online.

## Connect the account {#connect}

1. Select the second account in the process list and check the QQ number in its details.
2. Choose **Load**. On the first connection, read the notice, acknowledge the risks and choose **Confirm and connect**.
3. Wait for **Online**. Open [Bot connections](onebot-config.md), switch to the second account and add a connection.

When both accounts serve an HTTP API on the same address, use separate ports, for example `3000` and `3001`. In Docker, [publish the corresponding ports](install-docker.md#ports-and-network) as well.

## Manage windows {#manage}

- **Open window** takes you to that account’s desktop. Use the pencil icon to name the window, for example “Work” or “Personal”.
- **Stop** quits QQ in that window. Choose **Start again** and open the window to check the sign-in status.
- **Unload** in the process details disconnects NowLuma and keeps QQ open.
