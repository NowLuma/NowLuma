import { createLogger } from '@nowluma/common/logger';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

const log = createLogger('QQDesktop');
const EXTRA_SLOTS = [2, 3, 4] as const;
type Slot = (typeof EXTRA_SLOTS)[number];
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
    const homeFor = (slot: Slot) => path.join(primaryHome, 'qq-instances', String(slot));
    const running = new Map<Slot, { child: ChildProcess; closed: Promise<void> }>();
    let pending: Promise<number | null> | undefined;

    async function start(slot: Slot, restoring: boolean): Promise<number> {
        const home = homeFor(slot);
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
            for (const slot of EXTRA_SLOTS) {
                if (existsSync(homeFor(slot))) {
                    try {
                        await start(slot, true);
                    } catch (error) {
                        log.warn('Could not reopen QQ window %d: %s', slot, String(error));
                    }
                }
            }
        },
        launch(): Promise<number | null> {
            if (pending) {
                return pending;
            }

            const slot = EXTRA_SLOTS.find((candidate) => !running.has(candidate));

            if (slot === undefined) {
                return Promise.resolve(null);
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
