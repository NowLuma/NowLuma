import { setImmediate } from 'node:timers/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ApiClient } from '../src/lib/api';
import { watchReporting } from '../src/telemetry/browser';
import { feedback, notifyReporting, type ReportingSettings } from '../src/telemetry/preferences';

const monitor = vi.hoisted(() => ({ openFeedback: vi.fn(), stop: vi.fn() }));
vi.mock('../src/telemetry/sentry', () => ({ startMonitoring: () => monitor }));

const enabled: ReportingSettings = {
    enabled: true,
    dsn: 'https://public@ingest.invalid/1',
    release: 'nowluma@2.6.0',
    appVersion: '2.6.0',
    deployment: 'native',
    environment: 'verification',
    installationId: '123e4567-e89b-42d3-a456-426614174000',
};
const request = vi.fn<ApiClient['request']>();
let dispose: (() => void) | undefined;

beforeEach(() => {
    vi.stubGlobal('document', new EventTarget());
    vi.stubGlobal('window', { setInterval, clearInterval });
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.clearAllMocks();
});
afterEach(() => {
    dispose?.();
    dispose = undefined;
    vi.unstubAllGlobals();
});

it('does not resume feedback when an earlier read resolves after opt-out or logout', async () => {
    request.mockResolvedValueOnce(Response.json(enabled));
    dispose = watchReporting({ request } as unknown as ApiClient);
    await vi.waitFor(() => expect(feedback.open).toBe(monitor.openFeedback));
    const stale = Promise.withResolvers<Response>();
    request.mockReturnValueOnce(stale.promise);
    document.dispatchEvent(new Event('visibilitychange'));
    notifyReporting({ ...enabled, enabled: false, dsn: null, installationId: null });
    expect(feedback.open).toBeUndefined();
    expect(monitor.stop).toHaveBeenCalledOnce();
    stale.resolve(Response.json(enabled));
    await setImmediate();
    expect(feedback.open).toBeUndefined();
    notifyReporting(enabled);
    await vi.waitFor(() => expect(feedback.open).toBe(monitor.openFeedback));
    dispose();
    dispose = undefined;
    notifyReporting(enabled);
    await setImmediate();
    expect(feedback.open).toBeUndefined();
    expect(monitor.stop).toHaveBeenCalledTimes(2);
});
