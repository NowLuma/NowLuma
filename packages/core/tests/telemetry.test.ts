import { channel } from 'node:diagnostics_channel';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { APP_VERSION } from '@nowluma/common/version';
import { startAnalytics } from '../src/telemetry/analytics';
import { installationId, telemetryDeployment } from '../src/telemetry/identity';
import { sanitizeError } from '../src/telemetry/sentry';

const root = process.cwd();
const messages = channel('nowluma.onebot.message.received');
let dir: string;
let analytics: ReturnType<typeof startAnalytics> | undefined;
const start = (startup = true) =>
    startAnalytics('phc_local', 'https://ingest.invalid', 'development', startup, installationId());
const events = vi.hoisted(() => vi.fn());
vi.mock('posthog-node', () => ({
    PostHog: class {
        capture = events;
        logger = { info: vi.fn() };
        optOut = vi.fn();
        shutdown = vi.fn();
    },
}));

beforeEach(() => {
    vi.useFakeTimers();
    events.mockClear();
    dir = mkdtempSync(path.join(tmpdir(), 'nowluma-analytics-'));
    process.chdir(dir);
});
afterEach(async () => {
    await analytics?.close(true);
    analytics = undefined;
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
    vi.useRealTimers();
});

it('counts deltas only, flushes the remainder on shutdown and keeps the installation id on restart', async () => {
    analytics = start();
    const id = readFileSync('config/telemetry-id', 'utf8');
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    messages.publish('private message');
    messages.publish('private message');
    vi.advanceTimersByTime(240000);
    messages.publish('private message');
    await analytics.close(false);
    analytics = start();
    const records = events.mock.calls.map(([record]) => record);
    expect(records.filter((r) => r.event === 'instance_started').map((r) => r.distinctId)).toEqual([
        id,
        id,
    ]);
    expect(records[0].properties).toMatchObject({
        app_version: APP_VERSION,
        $app_version: APP_VERSION,
        environment: 'development',
        platform: process.platform,
        architecture: process.arch,
        node_version: process.versions.node,
    });
    expect(['docker', 'native']).toContain(records[0].properties.deployment);
    expect(
        records
            .filter((r) => r.event === 'instance_heartbeat')
            .map((r) => r.properties.received_count),
    ).toEqual([0, 2, 0, 1, 0]);
    expect(JSON.stringify(records)).not.toContain('private message');
});

it('discards pending counts on opt-out and does not backfill activity on re-enable', async () => {
    analytics = start();
    messages.publish(undefined);
    await analytics.close(true);
    messages.publish(undefined);
    vi.advanceTimersByTime(240000);
    analytics = start(false);
    vi.advanceTimersByTime(120000);
    expect(events.mock.calls.map(([r]) => [r.event, r.properties.received_count])).toEqual([
        ['instance_started', undefined],
        ['instance_heartbeat', 0],
        ['instance_heartbeat', 0],
        ['instance_heartbeat', 0],
    ]);
});

it('removes request, log, account, and exception details while retaining stack locations', () => {
    const event = sanitizeError(
        {
            type: undefined,
            message: 'private',
            user: { id: 'private', username: 'private' },
            tags: { app_version: APP_VERSION, deployment: 'docker', account: 'private' },
            request: { url: 'private' },
            debug_meta: {
                images: [
                    {
                        type: 'sourcemap',
                        code_file: 'file:///private/main.mjs?private',
                        debug_id: 'fixture',
                    },
                ],
            },
            breadcrumbs: [{ message: 'private' }],
            extra: { data: 'private' },
            exception: {
                values: [
                    {
                        type: 'TypeError',
                        value: 'private',
                        stacktrace: {
                            frames: [
                                {
                                    filename: 'C:\\private\\main.mjs?private',
                                    abs_path: 'file:///private/main.mjs#private',
                                    lineno: 13,
                                    vars: { value: 'private' },
                                    context_line: 'private',
                                },
                            ],
                        },
                    },
                ],
            },
        },
        '123e4567-e89b-42d3-a456-426614174000',
    );
    expect(event.user).toEqual({ id: '123e4567-e89b-42d3-a456-426614174000' });
    expect(event.tags).toMatchObject({ app_version: APP_VERSION, deployment: telemetryDeployment });
    expect(event.debug_meta?.images?.[0]).toMatchObject({
        code_file: 'app:///main.mjs',
        debug_id: 'fixture',
    });
    expect(JSON.stringify(event)).not.toContain('private');

    expect(event.exception?.values?.[0].stacktrace?.frames?.[0]).toMatchObject({
        filename: event.debug_meta?.images?.[0].code_file,
        lineno: 13,
    });
});
