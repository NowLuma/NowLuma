import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const timeout = 3000;

async function desktopWindows() {
    const { stdout } = await run(
        'xprop',
        ['-root', '-notype', '_NET_CLIENT_LIST', '_NET_ACTIVE_WINDOW'],
        { timeout },
    );
    const [clients, focused] = stdout.split('\n');
    const ids: string[] = clients?.match(/0x[0-9a-f]+/gi) ?? [];
    const active = focused?.match(/0x[0-9a-f]+/i)?.[0];
    return { ids, active };
}

/** Only activate managed top-level windows, never Chromium's hidden utility windows. */
async function findWindow(pid: number): Promise<string | undefined> {
    const { ids } = await desktopWindows();

    for (const id of ids) {
        const { stdout } = await run('xprop', ['-id', id, '-notype', '_NET_WM_PID'], {
            timeout,
        }).catch((error) => {
            // A splash window may disappear between reading the client list and its PID.
            if (error.code === 1) {
                return { stdout: '' };
            }

            throw error;
        });

        if (Number(stdout.match(/=\s*(\d+)/)?.[1]) === pid) {
            return id;
        }
    }

    return undefined;
}

function activate(window: string) {
    return run('xdotool', ['windowactivate', '--sync', window], { timeout });
}

export async function switchDockerWindow(): Promise<void> {
    const { ids, active } = await desktopWindows();

    if (ids.length) {
        await activate(ids[(ids.indexOf(active ?? '') + 1) % ids.length]!);
    }
}

export async function focusQqWindow(pid: number, current: () => boolean): Promise<boolean> {
    // A just-launched Electron process does not have a window until X11 maps it.
    const deadline = Date.now() + 12_000;

    do {
        if (!current()) {
            return false;
        }

        const window = await findWindow(pid);

        if (window && current()) {
            await activate(window);
            return true;
        }

        await delay(350);
    } while (Date.now() < deadline);

    return false;
}
