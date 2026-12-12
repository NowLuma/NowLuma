import { mkdtempSync, rmSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OneBotManager } from '@nowluma/onebot/manager';
import { QqInstanceError, type QqWindowControls } from '../src/docker-qq-instances';
import { initWebUI } from '../src/webui/server';
import { WebuiAuth } from '../src/webui/auth';

const capture = vi.hoisted(() => ({
    fetch: undefined as ((req: Request) => Response | Promise<Response>) | undefined,
}));
vi.mock('@hono/node-server', () => ({
    serve: vi.fn(
        (options: { fetch: typeof capture.fetch }, listen: (info: { port: number }) => void) => {
            capture.fetch = options.fetch;
            const server = new EventEmitter();
            Object.assign(server, { close: (done: () => void) => done() });
            queueMicrotask(() => listen({ port: 5099 }));
            return server;
        },
    ),
}));
vi.mock('../src/webui/port', () => ({ findAvailablePort: vi.fn(async () => 5099) }));
let temporary: string;
let cwd: string;
let server: Awaited<ReturnType<typeof initWebUI>> | undefined;
beforeEach(() => {
    cwd = process.cwd();
    temporary = mkdtempSync(path.join(os.tmpdir(), 'nowluma-desktop-auth-'));
    process.chdir(temporary);
    vi.stubEnv('NOWLUMA_DEV_MODE', '0');
    vi.stubEnv('NOWLUMA_DESKTOP_PROXY', '1');
    vi.stubEnv('NOWLUMA_ACCEPT_EULA', '');
    vi.stubEnv('NOWLUMA_ACCEPT_PRIVACY', '');
});
afterEach(async () => {
    await server?.stop();
    server = undefined;
    process.chdir(cwd);
    rmSync(temporary, { recursive: true, force: true });
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

function call(route: string, token = '', body?: unknown, cookie = '') {
    return capture.fetch!(
        new Request(`http://localhost:5099${route}`, {
            method: body === undefined ? 'GET' : 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Nowluma-Token': token,
                Cookie: cookie,
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
    );
}

function desktopCookie(response: Response) {
    const cookies = response.headers
        .getSetCookie()
        .filter((value) => value.startsWith('nowluma_desktop_session='));
    return cookies.at(-1)!.split(';', 1)[0]!;
}

function windowControls(): QqWindowControls {
    return {
        list: () => [{ id: 1, label: 'Work', state: 'running', pid: 1234 }],
        launch: vi.fn(async () => ({ id: 2, pid: 4321 })),
        start: vi.fn(async (id: number) => ({ id, pid: 4322 })),
        stop: vi.fn(async (_id: number, pid: number | null) => {
            if (pid !== 1234) {
                throw new QqInstanceError('QQ_STATE_CHANGED');
            }
        }),
        rename: vi.fn(),
        focus: vi.fn(),
    };
}

describe('desktop uses the actual WebUI authorization gates', () => {
    it('does not bypass required agreements and rejects a logged-out cookie', async () => {
        vi.stubEnv('NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD', 'Initial!Password123');
        const qqWindows = windowControls();
        server = await initWebUI(5099, {} as OneBotManager, undefined, undefined, { qqWindows });
        const login = await call('/api/login', '', { password: 'Initial!Password123' });
        const { token } = (await login.json()) as { token: string };
        const cookie = desktopCookie(login);
        expect((await call('/desktop/', '', undefined, cookie)).status).toBe(401);
        expect((await call('/api/desktop/session', token, {})).status).toBe(403);
        expect((await call('/api/processes/launch', token, {})).status).toBe(403);
        const { version } = (await (await call('/api/agreements', token)).json()) as {
            version: string;
        };
        expect((await call('/api/agreements/record-consent', token, { version })).status).toBe(200);
        expect((await call('/desktop/', '', undefined, cookie)).status).toBe(200);
        expect((await call('/api/desktop/session', '', {}, cookie)).status).toBe(401);
        expect((await call('/api/processes/launch', '', {}, cookie)).status).toBe(401);
        expect(qqWindows.launch).not.toHaveBeenCalled();
        const launch = await call('/api/processes/launch', token, {});
        expect(launch.status).toBe(202);
        expect(await launch.json()).toEqual({ id: 2, pid: 4321 });
        const base = '/api/processes/instances';
        expect((await call(base, '', undefined, cookie)).status).toBe(401);
        expect(await (await call(base, token)).json()).toEqual({ instances: qqWindows.list() });
        expect((await call(`${base}/01/start`, token, {})).status).toBe(400);
        expect((await call(`${base}/1/stop`, token, {})).status).toBe(400);
        expect((await call(`${base}/1/stop`, '', { pid: 1234 }, cookie)).status).toBe(401);
        expect(qqWindows.stop).not.toHaveBeenCalled();
        expect((await call(`${base}/1/stop`, token, { pid: 2345 })).status).toBe(409);
        expect((await call(`${base}/1/stop`, token, { pid: 1234 })).status).toBe(200);
        expect((await call(`${base}/1/rename`, token, { label: 'bad\nname' })).status).toBe(400);
        expect((await call(`${base}/1/rename`, token, { label: 'x'.repeat(33) })).status).toBe(400);
        expect(qqWindows.rename).not.toHaveBeenCalled();
        expect((await call(`${base}/1/rename`, token, { label: ' 客服 ' })).status).toBe(200);
        expect(qqWindows.rename).toHaveBeenCalledExactlyOnceWith(1, '客服');
        expect(await (await call(`${base}/1/start`, token, {})).json()).toEqual({
            id: 1,
            pid: 4322,
        });
        await call('/api/logout', token, {});
        expect((await call('/desktop/', '', undefined, cookie)).status).toBe(401);
        expect((await call('/api/processes/launch', token, {})).status).toBe(401);
        expect(qqWindows.launch).toHaveBeenCalledTimes(1);
    });

    it('blocks the desktop before first password rotation and invalidates its cookie on rotation', async () => {
        vi.stubEnv('NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD', '');
        vi.stubEnv('NOWLUMA_ACCEPT_EULA', '1');
        vi.stubEnv('NOWLUMA_ACCEPT_PRIVACY', '1');
        const original = WebuiAuth.prototype.takeInitialPassword;
        let password = '';
        vi.spyOn(WebuiAuth.prototype, 'takeInitialPassword').mockImplementation(function (
            this: WebuiAuth,
        ) {
            const value = original.call(this);
            password = value ?? '';
            return value;
        });
        const qqWindows = windowControls();
        vi.mocked(qqWindows.launch).mockRejectedValue(new Error('QQ could not start'));
        server = await initWebUI(5099, {} as OneBotManager, undefined, undefined, { qqWindows });
        const login = await call('/api/login', '', { password });
        const { token, mustChangePassword } = (await login.json()) as {
            token: string;
            mustChangePassword: boolean;
        };
        expect(mustChangePassword).toBe(true);
        const cookie = desktopCookie(login);
        expect((await call('/desktop/', '', undefined, cookie)).status).toBe(401);
        expect((await call('/api/desktop/session', token, {})).status).toBe(403);
        expect((await call('/api/processes/launch', token, {})).status).toBe(403);
        expect(qqWindows.launch).not.toHaveBeenCalled();
        const newPassword = 'lowercase7';
        const check = await call('/api/auth/check-strength', token, { password: newPassword });
        expect(await check.json()).toMatchObject({
            valid: true,
            rules: expect.arrayContaining([
                expect.objectContaining({ id: 'upper', ok: false, optional: true }),
                expect.objectContaining({ id: 'special', ok: false, optional: true }),
            ]),
        });
        const rotation = await call('/api/auth/change-password', token, {
            oldPassword: password,
            newPassword,
        });
        expect(rotation.status).toBe(200);
        const rotated = (await rotation.json()) as {
            success: boolean;
            requireRelogin: boolean;
            token: string;
        };
        expect(rotated).toMatchObject({ success: true, requireRelogin: false });
        expect(rotated.token).not.toBe(token);
        expect((await call('/desktop/', '', undefined, cookie)).status).toBe(401);
        expect((await call('/desktop/', '', undefined, desktopCookie(rotation))).status).toBe(200);
        const failed = await call('/api/processes/launch', rotated.token, {});
        expect(failed.status).toBe(500);
        expect(await failed.json()).toMatchObject({ code: 'QQ_LAUNCH_FAILED' });
    });
});
