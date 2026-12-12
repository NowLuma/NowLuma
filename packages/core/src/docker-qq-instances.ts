import { createLogger } from '@nowluma/common/logger';
import type { QqWindow, StartedQq } from '@nowluma/common/qq-windows';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import {
    prepareQqEnvironment,
    profileDirectory,
    readProfile,
    saveProfile,
    type ProfileSettings,
} from './docker-qq-profiles';
import { focusQqWindow } from './docker-qq-windows';

const log = createLogger('QQDesktop');
const RECOVERY_DELAYS = [2_000, 5_000, 15_000];
const STABLE_RUN = 60_000;

export class QqInstanceError extends Error {
    constructor(readonly code: 'QQ_NOT_FOUND' | 'QQ_STATE_CHANGED') {
        super(code);
    }
}

type Runtime =
    | { state: 'stopped' | 'failed' }
    | { state: 'recovering'; timer: NodeJS.Timeout }
    | { state: 'starting' | 'running' | 'stopping'; child: ChildProcess };

/** One owner for the child, its retry timer and the operator's intent, including QQ 1. */
class QqInstance {
    private runtime: Runtime = { state: 'stopped' };
    private settings?: ProfileSettings;
    private crashes = 0;
    private shuttingDown = false;

    constructor(
        readonly id: number,
        private readonly home: string,
        private readonly changed: () => void,
    ) {}

    snapshot(): QqWindow {
        return {
            id: this.id,
            label: this.settings?.label ?? '',
            state: this.runtime.state,
            pid: 'child' in this.runtime ? (this.runtime.child.pid ?? null) : null,
        };
    }

    private transition(runtime: Runtime) {
        this.runtime = runtime;
        this.changed();
    }

    private update(patch: Partial<ProfileSettings>) {
        const next = { ...(this.settings ?? readProfile(this.home)), ...patch };
        saveProfile(this.home, next);
        this.settings = next;
    }

    rename(label: string) {
        this.update({ label });
        this.changed();
    }

    async restore() {
        try {
            this.settings = readProfile(this.home);

            if (this.settings.autoStart) {
                await this.spawn();
            }
        } catch (error) {
            this.transition({ state: 'failed' });
            log.warn('Could not restore QQ %d: %s', this.id, String(error));
        }
    }

    async start() {
        if (
            this.shuttingDown ||
            (this.runtime.state !== 'stopped' && this.runtime.state !== 'failed')
        ) {
            throw new QqInstanceError('QQ_STATE_CHANGED');
        }

        this.crashes = 0;

        if (!this.settings?.autoStart) {
            this.update({ autoStart: true });
        }

        return this.spawn();
    }

    private async spawn() {
        try {
            const child = spawn('/opt/QQ/qq', ['--no-sandbox'], {
                cwd: this.home,
                env: prepareQqEnvironment(this.home),
                stdio: ['ignore', 'inherit', 'inherit'],
            });
            const started = Date.now();
            child.once('close', (code, signal) => {
                if ('child' in this.runtime && this.runtime.child === child) {
                    this.onExit(code, signal, Date.now() - started);
                }
            });
            child.on('error', (error) => log.warn('QQ %d: %s', this.id, error.message));
            this.transition({ state: 'starting', child });
            await once(child, 'spawn');

            if (this.runtime.state === 'starting') {
                this.transition({ state: 'running', child });
            }

            return { id: this.id, pid: child.pid! };
        } catch (error) {
            this.transition({ state: 'failed' });
            throw error;
        }
    }

    private onExit(code: number | null, signal: NodeJS.Signals | null, uptime: number) {
        log.info('QQ %d exited (%s)', this.id, signal ?? code);

        if (this.runtime.state === 'starting') {
            this.transition({ state: 'failed' });
            return;
        }

        if (this.shuttingDown || this.runtime.state === 'stopping') {
            this.transition({ state: 'stopped' });
            return;
        }

        if (code === 0) {
            // Quit inside QQ is deliberate too. A service shutdown must not change this flag.
            try {
                this.update({ autoStart: false });
                this.transition({ state: 'stopped' });
            } catch (error) {
                log.error('Could not save QQ %d exit: %s', this.id, String(error));
                this.transition({ state: 'failed' });
            }

            return;
        }

        if (uptime >= STABLE_RUN) {
            this.crashes = 0;
        }

        const delay = RECOVERY_DELAYS[this.crashes++];

        if (delay === undefined) {
            log.error('QQ %d repeatedly exited; automatic recovery paused', this.id);
            this.transition({ state: 'failed' });
            return;
        }

        const timer = setTimeout(() => {
            void this.spawn().catch((error) =>
                log.error('Could not restart QQ %d: %s', this.id, String(error)),
            );
        }, delay);
        this.transition({ state: 'recovering', timer });
    }

    async stop(expectedPid: number | null) {
        const current = this.runtime;

        if (
            (current.state !== 'running' && current.state !== 'recovering') ||
            expectedPid !== this.snapshot().pid
        ) {
            throw new QqInstanceError('QQ_STATE_CHANGED');
        }

        // Commit the stop before signalling, so a concurrent container restart respects it.
        this.update({ autoStart: false });
        await this.terminate();
    }

    shutdown() {
        this.shuttingDown = true;
        return this.terminate();
    }

    private async terminate() {
        const current = this.runtime;

        if (current.state === 'recovering') {
            clearTimeout(current.timer);
            this.transition({ state: 'stopped' });
        } else if ('child' in current) {
            const { child } = current;

            if (current.state === 'stopping') {
                await once(child, 'close');
                return;
            }

            this.transition({ state: 'stopping', child });
            const closed = once(child, 'close');
            child.kill('SIGTERM');
            const force = setTimeout(() => child.kill('SIGKILL'), 4_000);

            try {
                await closed;
            } finally {
                clearTimeout(force);
            }
        }
    }

    async focus(active: () => boolean) {
        const current = this.runtime;
        return (
            current.state === 'running' &&
            focusQqWindow(current.child.pid!, () => this.runtime === current && active())
        );
    }
}

export interface QqWindowControls {
    list(): QqWindow[];
    launch(): Promise<StartedQq>;
    start(id: number): Promise<StartedQq>;
    stop(id: number, pid: number | null): Promise<void>;
    rename(id: number, label: string): void;
    focus(id: number, active: () => boolean): Promise<boolean>;
}

interface DockerQqInstances extends QqWindowControls {
    restore(): Promise<void>;
    shutdown(): Promise<void>;
}

export function createDockerQqInstances(
    primaryHome: string,
    changed: () => void,
): DockerQqInstances {
    const directory = profileDirectory(primaryHome);
    const clients = new Map<number, QqInstance>();
    let closing = false;

    function get(id: number) {
        const client = clients.get(id);

        if (!client) {
            throw new QqInstanceError('QQ_NOT_FOUND');
        }

        if (closing) {
            throw new QqInstanceError('QQ_STATE_CHANGED');
        }

        return client;
    }

    return {
        async restore() {
            for (const [id, home] of directory.homes) {
                const client = new QqInstance(id, home, changed);
                clients.set(id, client);
                await client.restore();
            }
        },
        list: () => Array.from(clients.values(), (client) => client.snapshot()),
        async launch() {
            if (closing) {
                throw new QqInstanceError('QQ_STATE_CHANGED');
            }

            const { id, home } = directory.allocate();
            const client = new QqInstance(id, home, changed);
            clients.set(id, client);
            return client.start();
        },
        start: (id: number) => get(id).start(),
        stop: (id: number, pid: number | null) => get(id).stop(pid),
        rename: (id: number, label: string) => get(id).rename(label),
        focus: async (id, active) => clients.get(id)?.focus(active) ?? false,
        async shutdown() {
            closing = true;
            await Promise.all(Array.from(clients.values(), (client) => client.shutdown()));
        },
    };
}
