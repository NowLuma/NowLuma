import { channel } from 'node:diagnostics_channel';
import { PostHog } from 'posthog-node';
import { telemetryProperties } from './identity';

const incoming = channel('nowluma.onebot.message.received');
const heartbeatMs = 120_000;

const actions = new Map([
    ['/api/desktop/session', 'desktop_opened'],
    ['/api/processes/launch', 'qq_window_opened'],
    ['/api/system/settings', 'settings_saved'],
    ['/api/system/storage/cleanup', 'storage_cleaned'],
    ['/api/update/download', 'update_requested'],
    ['/api/update/restart', 'update_restart_requested'],
]);

export function startAnalytics(
    key: string,
    host: string,
    environment: string,
    startup: boolean,
    distinctId: string,
) {
    const properties = telemetryProperties(environment);
    const controller = new AbortController();
    const service = { serviceName: 'nowluma', serviceVersion: properties.app_version };
    const client = new PostHog(key, {
        host,
        metrics: service,
        logs: service,
        traces: service,
        disableGeoip: true,
        fetchRetryCount: 2,
        requestTimeout: 3000,
        flushInterval: 3000,
        fetch: (url, options) => {
            const signal = options.signal
                ? AbortSignal.any([controller.signal, options.signal])
                : controller.signal;
            return fetch(url, { ...options, signal, redirect: 'error' });
        },
    });
    let received = 0;
    const count = () => {
        received++;
    };
    function capture(event: string, extra?: Record<string, unknown>) {
        client.capture({
            distinctId,
            event,
            properties: extra ? { ...properties, ...extra } : properties,
        });
    }
    function heartbeat() {
        capture('instance_heartbeat', { received_count: received });
        received = 0;
    }
    if (startup) {
        capture('instance_started', {
            $set: properties,
            $set_once: { first_version: properties.app_version },
        });
        client.logger.info('Instance started', properties);
    }
    heartbeat();
    incoming.subscribe(count);
    const timer = setInterval(heartbeat, heartbeatMs);
    timer.unref();
    return {
        begin(path: string) {
            const event = actions.get(path);
            if (!event) return;
            const span = client.startSpan(event);
            const start = performance.now();
            return (status: number) => {
                span.setAttribute('http.response.status_code', status);
                span.end();
                if (controller.signal.aborted) return;
                client.metrics.histogram('console.action.duration', performance.now() - start, {
                    unit: 'ms',
                    attributes: { action: event, status, environment },
                });
                if (status >= 200 && status < 300) capture(event);
            };
        },
        failure(status: number) {
            const error = new Error('Console HTTP ' + status);
            // Keep local paths, the original exception and the request out of error events.
            error.stack = error.message;
            client.captureException(error, { distinctId, properties: { ...properties, status } });
            client.logger.error('Console request failed', { ...properties, status });
        },
        async close(discard: boolean) {
            incoming.unsubscribe(count);
            clearInterval(timer);
            if (discard) {
                controller.abort();
                await client.optOut();
            } else if (received) heartbeat();
            await client.shutdown(1500);
        },
    };
}
