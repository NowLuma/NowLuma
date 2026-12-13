import type { ErrorInfo } from 'react';
import type { ApiClient } from '@/lib/api';
import {
    feedback,
    preferenceChanged,
    requestReporting,
    type ReportingSettings,
} from './preferences';

let current: ReturnType<typeof import('./sentry').startMonitoring> | undefined;

export function reportReactError(error: unknown, info: ErrorInfo) {
    console.error(error);
    current?.report(error, info);
}

export function watchReporting(api: ApiClient) {
    const channel =
        typeof BroadcastChannel === 'function' ? new BroadcastChannel('nowluma-reporting') : null;
    let pending: AbortController | undefined;

    function stop() {
        feedback.open = undefined;
        current?.stop();
        current = undefined;
    }

    async function sync(saved?: ReportingSettings) {
        pending?.abort();
        const request = new AbortController();
        pending = request;
        try {
            const settings =
                saved ??
                (await requestReporting(
                    api,
                    undefined,
                    AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
                ));
            if (request.signal.aborted) return;
            preferenceChanged.dispatchEvent(new CustomEvent('synced', { detail: settings }));
            if (!settings.enabled || !settings.dsn || !settings.installationId) {
                stop();
                return;
            }
            const { startMonitoring } = await import('./sentry');
            if (request.signal.aborted) return;
            current = startMonitoring(settings);
            feedback.open = current?.openFeedback;
        } catch {
            if (!request.signal.aborted) stop();
        }
    }

    function changed(event: Event) {
        const saved = (event as CustomEvent<ReportingSettings>).detail;
        void sync(saved);
        channel?.postMessage(saved.enabled);
    }
    function refresh() {
        if (!document.hidden) void sync();
    }
    preferenceChanged.addEventListener('change', changed);
    channel?.addEventListener('message', (event) => {
        if (event.data === false) stop();
        void sync();
    });
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(() => void sync(), 60_000);
    void sync();
    return () => {
        pending?.abort();
        window.clearInterval(interval);
        document.removeEventListener('visibilitychange', refresh);
        preferenceChanged.removeEventListener('change', changed);
        channel?.close();
        stop();
    };
}
