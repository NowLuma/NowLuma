---
title: Logs
description: Live logs, four view presets, level filters, search, highlight rules, server log level, TRACE warning, export and clearing.
tutorial: logs
---

# Logs

Open **Logs** (`/logs`). The page heading is **Runtime logs**. Read the error first, then use filters and search to narrow it down.

![Run log stream with level and search filters](/images/tutorials/logs.png)

## Live stream

The header shows **Live**, **Connecting**, **Reconnecting** or **Disconnected**, plus the filtered count. If the stream drops, entries already read stay on screen and the state changes to **Disconnected**.

Entries are coloured by level: `TRACE`, `DEBUG`, `INFO`, `SUCCESS`, `WARN`, `ERROR`. Colour is only a cue. Search and filtering use the text.

## Presets

| Preset      | Content                                      |
| ----------- | -------------------------------------------- |
| Development | All levels, 2000 lines, auto-scroll and wrap |
| Operations  | INFO and above, 1000 lines                   |
| Minimal     | WARN and ERROR only, 500 lines               |
| Custom      | Shown after you change any setting           |

The preset is saved as a page preference and survives a refresh. Switching a preset changes the visible levels, line limit, auto-scroll and wrapping together.

## Level filter

Level buttons are multi-select. With every level off, no entries are shown. Filtering changes only the view. The server keeps its log.

## Search and display options

Search accepts messages, modules or levels. **Clear search** removes the query. The toolbar has:

| Control        | Effect                                                       |
| -------------- | ------------------------------------------------------------ |
| Auto-scroll    | Toggles between **Auto-scroll on** and **Auto-scroll paused** |
| Wrap lines     | Wraps long lines. Turn it off to scroll horizontally         |
| Display options | Opens the server level and highlight rules                  |

Auto-scroll follows only while you stay at the bottom. Scrolling up does not force you back down.

### Highlight rules

Under **Display options**, add a **Highlight keyword** and choose Amber, Rose, Emerald, Sky blue or Violet. Up to 20 rules are saved and survive a refresh. Removing a rule does not remove log entries.

Highlights change the background of matches only. They do not change filtering.

## Server log level and TRACE

**Server log level** controls how much the server writes:

- Normal levels affect the console and live stream. First-login credentials appear only in the startup terminal.
- The file level is set by an environment variable, default `debug`.
- Changing the level asks the server. On failure, **Failed to update the server log level** appears and the old value stays.

Selecting `TRACE` opens **Enable TRACE logging?** with the risks. The confirm button is **Enable TRACE**. While TRACE is on, a red banner reads **TRACE is on: large amounts of data may be recorded without redaction**, with **Restore INFO** to turn it off.

Keep TRACE on only while investigating. Redact account, message and path data before sharing a log.

## Export and clear

| Control              | Result                                                             |
| -------------------- | ------------------------------------------------------------------ |
| **Export view**      | Exports the filtered text. Disabled when there is nothing to export |
| **Export full TRACE** | Reads the server TRACE file. It can be slow and reports **Failed to export TRACE** on error |
| **Clear view**       | After **Clear the current log view?**, clears only the browser view. The server buffer stays |

New entries continue to arrive after clearing. Export first when the log is evidence.

## Save and apply

| Item                                             | Saved as                   | Applies                                               |
| ------------------------------------------------ | -------------------------- | ----------------------------------------------------- |
| Preset, levels, search, scroll, wrap, highlights | Page preference, auto-save | Immediately and after a refresh                       |
| Server log level                                 | Server setting             | Immediately. The file level still follows the environment |
| Clear view                                       | Current browser            | Immediately, not persisted                            |

## Troubleshooting

- **No entries**: Check the stream state. If it says **Disconnected**, check the service and network, then select **Refresh**.
- **Too much output**: Use **Operations** or **Minimal**, or turn off some levels.
- **A recent event is missing**: Clear the search or check the level filter. If auto-scroll is paused, scroll to the bottom.
- **TRACE export fails**: Confirm TRACE is enabled and the server can write the file.
- **Colours are hard to see**: Level text is still present. High-contrast mode is available in Appearance.

To test actions or inspect message flow, open [Debug tools](debug.md), or return to [Connection overview](overview.md) and select **Logs**.
