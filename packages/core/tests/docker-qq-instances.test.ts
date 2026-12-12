import type * as ChildProcessModule from 'node:child_process';
import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDockerQqInstances } from '../src/docker-qq-instances';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async (importOriginal) => ({
    ...(await importOriginal<typeof ChildProcessModule>()),
    spawn,
}));

class Client extends EventEmitter {
    constructor(readonly pid: number) {
        super();
    }
    kill(signal: string) {
        queueMicrotask(() => this.emit('close', null, signal));
    }
}

let root: string;
const clients: Client[] = [];

const open = async () => {
    const manager = createDockerQqInstances(root, vi.fn());
    await manager.restore();
    return manager;
};

beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'nowluma-windows-'));
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    spawn.mockImplementation(() => {
        const client = new Client(100 + clients.length);
        clients.push(client);
        queueMicrotask(() => client.emit('spawn'));
        return client;
    });
});
afterEach(() => {
    vi.useRealTimers();
    spawn.mockReset();
    clients.length = 0;
    rmSync(root, { recursive: true, force: true });
});

describe('QQ window lifecycle', () => {
    it('keeps stopped profiles separate from new clients, including the primary HOME', async () => {
        const manager = await open();
        const second = await manager.launch();
        manager.rename(second.id, 'Work');
        await manager.stop(1, 100);
        const third = await manager.launch();
        expect(third.id).toBe(3);
        expect(spawn.mock.calls.map(([, , opts]) => opts.env.HOME)).toEqual([
            root,
            path.join(root, 'qq-instances', '2'),
            path.join(root, 'qq-instances', '3'),
        ]);
        clients[2].emit('close', 0, null);
        await manager.shutdown();
        const restored = await open();
        expect(restored.list()).toEqual([
            { id: 1, label: '', pid: null, state: 'stopped' },
            { id: 2, label: 'Work', pid: 103, state: 'running' },
            { id: 3, label: '', pid: null, state: 'stopped' },
        ]);
        const starting = restored.start(1);
        await expect(restored.start(1)).rejects.toMatchObject({ code: 'QQ_STATE_CHANGED' });
        expect(await starting).toEqual({ id: 1, pid: 104 });
        expect(spawn.mock.lastCall?.[2].env.HOME).toBe(root);
        await expect(restored.stop(1, 100)).rejects.toMatchObject({ code: 'QQ_STATE_CHANGED' });
        expect(restored.list()[0].pid).toBe(104);
        await restored.shutdown();
    });

    it('reopens legacy profiles in order without clobbering invalid settings', async () => {
        for (const name of ['2', '6', '04', 'abc']) {
            mkdirSync(path.join(root, 'qq-instances', name), { recursive: true });
        }

        const settings = path.join(root, 'qq-instances', '2', '.nowluma-qq.json');
        writeFileSync(settings, 'invalid');
        const manager = await open();
        expect(manager.list().map(({ id, state }) => [id, state])).toEqual([
            [1, 'running'],
            [2, 'failed'],
            [6, 'running'],
        ]);
        await expect(manager.start(2)).rejects.toThrow();
        expect(readFileSync(settings, 'utf8')).toBe('invalid');
        expect((await manager.launch()).id).toBe(7);
        await manager.shutdown();
    });

    it('isolates crashes, bounds a restart loop, and permits an explicit retry', async () => {
        const manager = await open();
        await manager.launch();

        for (const index of [1, 2, 3, 4]) {
            clients[index].emit('close', null, 'SIGKILL');
            await vi.advanceTimersByTimeAsync(16_000);
        }

        expect(manager.list()).toMatchObject([
            { pid: 100, state: 'running' },
            { pid: null, state: 'failed' },
        ]);
        expect(await manager.start(2)).toEqual({ id: 2, pid: 105 });
        expect(spawn.mock.lastCall?.[2].env.HOME).toBe(path.join(root, 'qq-instances', '2'));
        await manager.shutdown();
    });

    it('cancels pending recovery on stop or shutdown but only persists a deliberate stop', async () => {
        const manager = await open();
        await manager.launch();

        for (const client of clients) {
            client.emit('close', 1, null);
        }

        await manager.stop(1, null);
        await manager.shutdown();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(spawn).toHaveBeenCalledTimes(2);
        const restored = await open();
        expect(restored.list()).toMatchObject([{ state: 'stopped' }, { state: 'running' }]);
        await restored.shutdown();
    });
});
