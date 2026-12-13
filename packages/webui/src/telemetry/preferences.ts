import type { ApiClient } from '@/lib/api';

export interface ReportingSettings {
    enabled: boolean;
    dsn: string | null;
    release: string;
    environment: string;
    appVersion: string;
    deployment: 'docker' | 'native';
    installationId: string | null;
}

export async function requestReporting(
    api: ApiClient,
    enabled?: boolean,
    signal?: AbortSignal,
): Promise<ReportingSettings> {
    const response = await api.request(
        '/api/telemetry',
        enabled === undefined
            ? { cache: 'no-store', signal }
            : { method: 'POST', body: JSON.stringify({ enabled }), signal },
    );
    if (!response.ok) throw new Error('Reporting preference unavailable');
    const data = await response.json();
    if (
        typeof data?.enabled !== 'boolean' ||
        (data.dsn !== null && typeof data.dsn !== 'string') ||
        typeof data.release !== 'string' ||
        typeof data.environment !== 'string' ||
        typeof data.appVersion !== 'string' ||
        !['docker', 'native'].includes(data.deployment) ||
        (data.installationId !== null &&
            (typeof data.installationId !== 'string' ||
                !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(data.installationId)))
    ) {
        throw new Error('Invalid reporting preference');
    }
    return data;
}

// Only the production entry installs a listener. The demo stays entirely in memory.
export const preferenceChanged = new EventTarget();
export function notifyReporting(settings: ReportingSettings) {
    preferenceChanged.dispatchEvent(new CustomEvent('change', { detail: settings }));
}

export const feedback = { open: undefined as undefined | ((chinese: boolean) => Promise<void>) };
