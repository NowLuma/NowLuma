import { createLogger } from '@nowluma/common/logger';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readdirSync, rmSync, type Dirent } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const log = createLogger('QQDesktop');
const FIRST_EXTRA_SLOT = 2;
const run = promisify(execFile);

/** Cycle the windows on the managed container display in client-list order. */
export async function switchDockerWindow(): Promise<void> {
    const { stdout } = await run(
        'xprop',
        ['-root', '-notype', '_NET_CLIENT_LIST', '_NET_ACTIVE_WINDOW'],
        { timeout: 3000 },
    );
    const [clients, focused] = stdout.split('\n');
    const windows = clients?.match(/0x[0-9a-f]+/gi);

    if (!windows?.length) {
        return;
    }

    const active = focused?.match(/0x[0-9a-f]+/i)?.[0];
    const next = windows[(windows.indexOf(active ?? '') + 1) % windows.length]!;
    await run('xdotool', ['windowactivate', '--sync', next], { timeout: 3000 });
}

/** Extra clients share the container desktop, but each owns its persisted HOME. */
export function createDockerQqInstances(primaryHome: string) {
    const profilesHome = path.join(primaryHome, 'qq-instances');
    const running = new Map<number, { child: ChildProcess; closed: Promise<void> }>();
    let pending: Promise<number> | undefined;

    async function start(slot: number, restoring: boolean): Promise<number> {
        const home = path.join(profilesHome, String(slot));
        const config = path.join(home, '.config');
        const qq = path.join(config, 'QQ');
        mkdirSync(qq, { recursive: true, mode: 0o700 });

        if (restoring) {
            // No old QQ is running at container boot. Chromium's profile locks
            // may still refer to the previous container's hostname and PID.
            for (const name of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
                rmSync(path.join(qq, name), { force: true });
            }
        }

        const env: NodeJS.ProcessEnv = {
            ...process.env,
            HOME: home,
            XDG_CONFIG_HOME: config,
            XDG_DATA_HOME: path.join(home, '.local', 'share'),
            XDG_CACHE_HOME: path.join(home, '.cache'),
            XDG_STATE_HOME: path.join(home, '.local', 'state'),
        };
        delete env.NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD;
        const child = spawn('/opt/QQ/qq', ['--no-sandbox'], {
            cwd: home,
            env,
            stdio: ['ignore', 'inherit', 'inherit'],
        });
        const closed = new Promise<void>((resolve) => {
            child.once('close', (code, signal) => {
                running.delete(slot);
                log.info('QQ window %d exited (%s)', slot, signal ?? code);
                resolve();
            });
        });
        running.set(slot, { child, closed });
        child.on('error', (error) => log.warn('QQ window %d: %s', slot, error.message));
        await once(child, 'spawn');
        return child.pid!;
    }

    return {
        async restore() {
            let profiles: Dirent[];

            try {
                profiles = readdirSync(profilesHome, { withFileTypes: true });
            } catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
                    log.warn('Could not read QQ profiles: %s', String(error));
                }

                return;
            }

            const slots: number[] = [];

            for (const profile of profiles) {
                const slot = Number(profile.name);

                if (
                    profile.isDirectory() &&
                    Number.isSafeInteger(slot) &&
                    slot >= FIRST_EXTRA_SLOT &&
                    String(slot) === profile.name
                ) {
                    slots.push(slot);
                }
            }

            for (const slot of slots.sort((a, b) => a - b)) {
                try {
                    await start(slot, true);
                } catch (error) {
                    log.warn('Could not reopen QQ window %d: %s', slot, String(error));
                }
            }
        },
        launch(): Promise<number> {
            if (pending) {
                return pending;
            }

            let slot = FIRST_EXTRA_SLOT;

            while (running.has(slot)) {
                slot++;
            }

            pending = start(slot, false).finally(() => {
                pending = undefined;
            });
            return pending;
        },
        async stop() {
            if (!running.size) {
                return;
            }

            const exits = [...running.values()].map(({ child, closed }) => {
                child.kill('SIGTERM');
                return closed;
            });
            await Promise.race([Promise.all(exits), delay(4_000, undefined, { ref: false })]);

            for (const { child } of running.values()) {
                child.kill('SIGKILL');
            }
        },
    };
}
