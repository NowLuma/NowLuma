---
title: First run
description: From the splash, console password and 2FA through the notices, a new password and display effects, to your first QQ account.
tutorial: first-run
---

# First run

Start NowLuma and open the console address. Sign in with the initial password from the installer or startup log, then complete up to three setup steps. To practise first, select **Load simulator** above.

The first visit checks the access password, then walks through **Usage and privacy**, **Set an access password** and **Display effects**. Setup ends with **Save and open dashboard**. Progress and errors appear next to the current step.

![First-run notices and the unchecked confirmation control](/images/tutorials/first-run.png)

## Splash

**Starting…** with skeleton placeholders means the app is checking the local session and backend. The sign-in page usually follows within a few seconds.

If it stays on this screen, confirm the service is running, the port is free, and the reverse proxy keeps `/api/`. In Docker, run `nowluma logs`. See [Troubleshooting](troubleshooting.md).

## Login

On **Sign in to the workspace**, enter the access password and select **Open workspace**. After setup, use the new password you choose here. Complete QQ passwords and QR scans inside the QQ window.

## Two-factor authentication

When 2FA is enabled, a correct password also needs a one-time code.

| Control                             | Use                                                                  |
| ----------------------------------- | -------------------------------------------------------------------- |
| **Verification code**               | Six-digit authenticator code. Paste the whole code into any cell     |
| **Use a recovery code**             | Switch to a one-time recovery code. Hyphens are ignored              |
| **Use a verification code instead** | Switch back to the six-digit code                                    |
| **Recovery code**                   | Each code works once. The remaining count is under account settings. |

A wrong code shows an error and keeps the digits you have already entered.

## Link login

Append `?token=<access password>` to sign in without typing the password. The console removes the parameter from the address bar before trying to sign in. If 2FA is enabled, enter the verification code as usual.

The link contains the access password, so keep it as private as the password itself. For remote access, use an [SSH tunnel or HTTPS](access-network.md).

## Reading notices and setting a password

After login, **First-time setup** arranges the steps as **Usage and privacy**, **Set an access password** and **Display effects**, starting from the first step that still needs work.

### Reading the notices

The step is labelled **Usage and privacy**. Its heading reads **Read the Usage Notice and Privacy Notice**.

- Under **Notices**, switch between the Usage Notice and Privacy Notice. Each shows its version and effective date.
- **Confirm and continue** becomes available after you select **I have read the Usage Notice and Privacy Notice**. The notice version appears below the checkbox.
- **Exit** returns to sign-in without recording an acknowledgement. If the notices fail to load, refresh the page. If submission fails, the screen keeps the error.

This step records that you read the notices. The GPL licence and your obligations stay the same.

### Setting the access password

- The heading is **Set a new access password**. The password you just used is the current one, so the page asks only for **New password** and **Confirm new password**.
- Use at least 10 characters, no whitespace, and a password different from the current one. Uppercase and symbol hints are guidance. The save button works when both entries match.
- After **Save and continue**, other sessions expire. This browser receives a new session and continues to display effects.
- Opening the wizard again from developer settings starts a rehearsal. **Finish rehearsal** leaves the real password and notice record untouched.

### Display effects

Choose **Motion** (**On** or **Off**) and **Glass material** (**Full glass** or **Frosted glass**), then select **Save and open dashboard**. Neither choice is preselected. The preview updates immediately, and the Connection overview opens after the server confirms the save.

Turning motion off keeps static glass. Frosted glass reduces refraction cost without changing the motion choice. System reduced-motion, reduced-transparency and high-contrast settings still apply. A rehearsal only previews the choices and restores the previous settings when you exit.

## What happens next

The Connection overview now shows the next step.

1. Open QQ and sign in. When the workflow says **Open QQ and sign in first**, select **I’ve opened QQ** to check again.
2. Open **QQ sessions**, select the process and choose **Load**.
3. The first **Load** opens **Confirm account connection**. Check the account, read the risk notice, select **I understand the risks of connecting this account**, then choose **Confirm and connect**. Continue when the state reaches **Online**. See [QQ sessions](qq-connection.md).
4. Open **Bot connections** and add an HTTP or WebSocket connection for this account.
5. When the workflow says **Connection ready**, select **Logs** to check messages.

In Docker, select **Open QQ desktop** to sign in to QQ from the browser. On Windows and Linux Lite, open QQ on the computer running NowLuma. To add another account, see [Multiple QQ accounts](multi-qq.md).

## Forgot password or lost 2FA

The console has one local account and no email recovery. Reset only when you cannot sign in. The reset removes 2FA and existing sessions. Other settings and QQ HOME stay in place.

For a **Docker installation**, configuration lives in a named volume, not the repository's `config/` directory. Stop the service from its installation directory, then mount the same volume with the original Compose configuration and keep the authentication file:

```bash
nowluma stop
docker compose --env-file deploy/.env -f deploy/docker-compose.yml run --rm --no-deps \
  --user 1000:1000 --entrypoint bash nowluma -lc '
    set -eu
    cd /app/config
    backup="webui.json.recovery-$(date -u +%Y%m%dT%H%M%SZ)"
    test -f webui.json
    test ! -e "$backup"
    mv -- webui.json "$backup"
  '
nowluma start
nowluma logs
```

For a **native runtime**, stop NowLuma with Ctrl+C. In the runtime directory that contains `index.mjs`, rename `config/webui.json` to an unused backup name, then start normally. The Windows executable's runtime is `%LOCALAPPDATA%\Nowluma`.

Read the startup log for the new initial password and complete first-run setup. Keep the old file. To roll back, stop the service, restore the original filename, and the old password, 2FA and sessions return with it. `NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD` supplies an initial password only when `webui.json` is absent. It does not override existing authentication.

## Notice status failed to load

**Could not load agreement status** means the console cannot verify the notice record yet.

- Select **Reload** to try again.
- Select **Sign out** to return to sign-in.
- Check that `/api/agreements` is reachable, the reverse proxy keeps the path, and the server time is correct.

## Save and restart

| Action                 | Stored in                    | Restart?                                                          |
| ---------------------- | ---------------------------- | ----------------------------------------------------------------- |
| Notice acknowledgement | Server config                | No                                                                |
| Password change        | `config/webui.json`          | No. Other sessions expire and this browser receives a new session |
| Display effects        | Server UI config             | No. The Connection overview opens after the save resolves         |
| Enable or disable 2FA  | `config/webui.json`          | No                                                                |
| Sign out               | Current browser session only | No                                                                |
