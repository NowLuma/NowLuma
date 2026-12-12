import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../src/lib/api/client';

const tokenStore = { load: () => 'test-token', save: () => undefined };

afterEach(() => vi.unstubAllGlobals());

describe('API response JSON', () => {
    it.each(['<html>proxy error</html>', '', 'null', '[]', '42'])(
        'rejects an invalid successful response instead of returning an empty list (%j)',
        async (body) => {
            vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })));
            const client = createApiClient({ tokenStore });

            await expect(client.processes.list()).rejects.toMatchObject({
                status: 502,
                code: 'INVALID_RESPONSE',
            });
        },
    );

    it.each([undefined, -1, 1.5, '4242'])(
        'does not confirm a new QQ process with an invalid PID (%j)',
        async (pid) => {
            vi.stubGlobal(
                'fetch',
                vi.fn().mockResolvedValue(Response.json({ id: 1, pid }, { status: 202 })),
            );
            const client = createApiClient({ tokenStore });

            await expect(client.processes.launch()).rejects.toMatchObject({
                status: 502,
                code: 'INVALID_RESPONSE',
            });
        },
    );

    it('rejects a launch for a different profile and a refused stop', async () => {
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValueOnce(Response.json({ id: 3, pid: 45 }))
                .mockResolvedValueOnce(Response.json({ success: false })),
        );
        const client = createApiClient({ tokenStore });
        await expect(client.processes.startWindow(2)).rejects.toMatchObject({
            code: 'INVALID_RESPONSE',
        });
        await expect(client.processes.stopWindow(2, 45)).rejects.toMatchObject({
            code: 'INVALID_RESPONSE',
        });
    });

    it('does not offer controls for an ambiguous window list', async () => {
        const row = { id: 2, state: 'running', label: 'Work', pid: 12 };
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValueOnce(Response.json({ instances: [row, { ...row, pid: 13 }] }))
                .mockResolvedValueOnce(Response.json({ instances: [{ ...row, pid: null }] })),
        );
        const client = createApiClient({ tokenStore });
        await expect(client.processes.windows()).rejects.toMatchObject({
            code: 'INVALID_RESPONSE',
        });
        await expect(client.processes.windows()).rejects.toMatchObject({
            code: 'INVALID_RESPONSE',
        });
    });

    it('preserves the HTTP status when an error response is not JSON', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue(
                new Response('<html>unavailable</html>', {
                    status: 503,
                    statusText: 'Service Unavailable',
                }),
            ),
        );
        const client = createApiClient({ tokenStore });

        await expect(client.processes.list()).rejects.toMatchObject({
            status: 503,
            message: 'Service Unavailable',
        });
    });

    it('does not turn a failed JSON body read into successful empty data', async () => {
        const failure = new Error('response stream interrupted');
        vi.stubGlobal(
            'fetch',
            vi
                .fn()
                .mockResolvedValue({ ok: true, status: 200, json: () => Promise.reject(failure) }),
        );
        const client = createApiClient({ tokenStore });

        await expect(client.processes.list()).rejects.toBe(failure);
    });
});
