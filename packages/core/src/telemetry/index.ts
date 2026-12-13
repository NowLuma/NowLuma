import { Hono, type MiddlewareHandler } from 'hono';
import { APP_VERSION } from '@nowluma/common/version';
import { readRuntimeConfig, updateRuntimeConfig } from '@nowluma/common/runtime';
import { startAnalytics } from './analytics';
import { installationId, telemetryDeployment } from './identity';
import { startSentry } from './sentry';

const release = 'nowluma@' + APP_VERSION;
const defaults = typeof __REPORTING__ === 'undefined' ? {} : __REPORTING__;
const environment =
    process.env.SENTRY_ENVIRONMENT ||
    (process.env.NOWLUMA_DEV_MODE === '1' ? 'development' : 'production');

export function createTelemetry(consented: boolean) {
    const routes = new Hono();
    const dsn = process.env.SENTRY_DSN ?? defaults.SENTRY_DSN;
    const browserDsn = process.env.SENTRY_FRONTEND_DSN ?? defaults.SENTRY_FRONTEND_DSN;
    const key = process.env.POSTHOG_PUBLIC_KEY ?? defaults.POSTHOG_PUBLIC_KEY;
    const host = process.env.POSTHOG_HOST ?? defaults.POSTHOG_HOST;
    let enabled = false;
    let startup = true;
    let id: string | null = null;
    let analytics: ReturnType<typeof startAnalytics> | undefined;
    let monitor: Awaited<ReturnType<typeof startSentry>>;
    let lifecycle = Promise.resolve();
    let generation = 0;
    function change(next: boolean, shutdown = false) {
        if (enabled === next) return;
        enabled = next;
        const current = ++generation;
        const active = () => current === generation;
        if (next && !id) {
            try {
                id = installationId();
            } catch {
                console.warn('NowLuma: installation ID unavailable; reporting paused.');
            }
        }
        if (next && id && !process.env.VITEST && host && key) {
            try {
                analytics = startAnalytics(key, host, environment, startup, id);
                startup = false;
            } catch {
                console.warn('NowLuma: could not start usage analytics.');
            }
        }
        const old = next ? undefined : analytics;
        if (!next) analytics = undefined;
        const stopped = old
            ?.close(!shutdown)
            .catch(() => console.warn('NowLuma: analytics shutdown failed.'));
        lifecycle = lifecycle
            .then(async () => {
                if (!next) {
                    await Promise.all([stopped, monitor?.close()]);
                    monitor = undefined;
                } else if (active() && id && dsn && !process.env.VITEST) {
                    monitor = await startSentry(
                        dsn,
                        release,
                        environment,
                        id,
                        () => active() || (shutdownRequested && current === generation - 1),
                    );
                }
            })
            .catch(() => console.warn('NowLuma: monitoring unavailable.'));
    }
    let shutdownRequested = false;
    const view = () => ({
        enabled,
        dsn: enabled && id && browserDsn ? browserDsn : null,
        release,
        environment,
        appVersion: APP_VERSION,
        deployment: telemetryDeployment,
        installationId: enabled ? id : null,
    });
    const acceptConsent = () => {
        consented = true;
        change(readRuntimeConfig().telemetryEnabled !== false);
    };
    if (consented) acceptConsent();
    routes.get('/', (c) => {
        c.header('Cache-Control', 'no-store');
        return c.json(view());
    });
    routes.post('/', async (c) => {
        const body: unknown = await c.req.json().catch(() => null);
        if (
            !body ||
            typeof body !== 'object' ||
            !('enabled' in body) ||
            typeof body.enabled !== 'boolean'
        )
            return c.json({ message: '请选择开启或关闭' }, 400);
        if (!consented || shutdownRequested) return c.json({ message: '服务尚未就绪' }, 409);
        try {
            updateRuntimeConfig({ telemetryEnabled: body.enabled });
        } catch {
            return c.json({ message: '设置保存失败' }, 500);
        }
        change(body.enabled);
        return c.json(view());
    });
    const middleware: MiddlewareHandler = async (c, next) => {
        const current = analytics;
        if (!enabled || !c.req.path.startsWith('/api/')) return next();
        const finish = c.req.method === 'POST' ? current?.begin(c.req.path) : undefined;
        if (monitor) await monitor.middleware(c, next);
        else await next();
        finish?.(c.res.status);
        if (current && current === analytics && c.res.status >= 500) current.failure(c.res.status);
    };
    return {
        routes,
        middleware,
        acceptConsent,
        close() {
            shutdownRequested = true;
            change(false, true);
            return lifecycle;
        },
    };
}
