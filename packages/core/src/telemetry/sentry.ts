import * as Sentry from '@sentry/node';
import { APP_VERSION } from '@nowluma/common/version';
import { diagnosticCollection, sourceFile } from '@nowluma/common/telemetry';
import { subscribeLogs } from '@nowluma/common/logger';
import { telemetryDeployment } from './identity';
import type { MiddlewareHandler } from 'hono';

const categories = new Set([
    'App',
    'Update',
    'WebUI',
    'OneBot',
    'Event',
    'KernelPolicy',
    'QQDesktop',
    'Bridge',
    'Notifications',
]);

const tags = {
    app_version: APP_VERSION,
    deployment: telemetryDeployment,
    platform: process.platform,
    architecture: process.arch,
};

// The original exception, log line and HTTP envelope can each contain account data.
export function sanitizeError(event: Sentry.ErrorEvent, id?: string): Sentry.ErrorEvent {
    delete event.request;
    event.user = id ? { id } : undefined;
    delete event.breadcrumbs;
    delete event.extra;
    delete event.server_name;
    delete event.message;
    delete event.transaction;
    event.tags = tags;
    for (const image of event.debug_meta?.images ?? []) {
        if (image.code_file) image.code_file = sourceFile(image.code_file);
    }
    if (event.contexts)
        event.contexts = { trace: event.contexts.trace, runtime: event.contexts.runtime };
    for (const value of event.exception?.values ?? []) {
        value.value = 'NowLuma runtime error';
        if (!/^[a-zA-Z]{1,48}Error$/.test(value.type ?? '')) value.type = 'Error';
        delete value.mechanism?.data;
        for (const frame of value.stacktrace?.frames ?? []) {
            delete frame.vars;
            delete frame.pre_context;
            delete frame.post_context;
            delete frame.context_line;
            delete frame.abs_path;
            if (frame.filename) frame.filename = sourceFile(frame.filename);
        }
    }
    return event;
}

export async function startSentry(
    dsn: string,
    release: string,
    environment: string,
    id: string,
    active: () => boolean,
) {
    const sampleRate = environment === 'production' ? 0.1 : 1;
    const integrations = [
        Sentry.eventFiltersIntegration(),
        Sentry.dedupeIntegration(),
        Sentry.linkedErrorsIntegration(),
        Sentry.processSessionIntegration(),
        Sentry.onUnhandledRejectionIntegration(),
        Sentry.onUncaughtExceptionIntegration({ exitEvenIfOtherHandlersAreRegistered: false }),
        Sentry.nodeRuntimeMetricsIntegration({
            collect: {
                cpuTime: true,
                memExternal: true,
                eventLoopDelayMin: true,
                eventLoopDelayMax: true,
                eventLoopDelayMean: true,
                eventLoopDelayP90: true,
            },
        }),
    ];
    // Other supported Node versions still get errors, traces, logs and metrics.
    if (
        process.versions.modules === '137' &&
        ['linux', 'win32', 'darwin'].includes(process.platform)
    ) {
        try {
            const { nodeProfilingIntegration } = await import('@sentry/profiling-node');
            integrations.push(nodeProfilingIntegration());
        } catch {
            console.warn('NowLuma: CPU profiler unavailable for this runtime.');
        }
    }
    if (!active()) return;
    const client = Sentry.init({
        dsn,
        release,
        environment,
        tracesSampleRate: sampleRate,
        profileSessionSampleRate: sampleRate,
        profileLifecycle: 'trace',
        enableRuntimeChannelInjection: false,
        defaultIntegrations: false,
        integrations,
        dataCollection: diagnosticCollection,
        serverName: 'NowLuma',
        initialScope: {
            user: { id },
            tags,
        },
        beforeSend: (event) => sanitizeError(event, id),
        beforeBreadcrumb: () => null,
        transport: (options) => {
            const transport = Sentry.makeNodeTransport(options);
            return {
                ...transport,
                send: (envelope) => (active() ? transport.send(envelope) : Promise.resolve({})),
            };
        },
    });
    if (!client) return;
    const unsubscribe = subscribeLogs(({ scope, level }) => {
        if (level === 'trace' || !active()) return;
        const component = categories.has(scope) ? scope : 'Runtime';
        Sentry.logger[level === 'success' ? 'info' : level]('Runtime log', { component, level });
    });
    Sentry.logger.info('NowLuma monitoring started');
    const middleware: MiddlewareHandler = async (c, next) => {
        const section = c.req.path.split('/', 4)[2];
        if (!section || section === 'telemetry' || section === 'state' || section === 'logs')
            return next();
        const name = [
            'system',
            'processes',
            'desktop',
            'kernel',
            'config',
            'update',
            'ui',
            'auth',
            'debug',
        ].includes(section)
            ? section
            : 'console';
        return Sentry.withIsolationScope(() =>
            Sentry.startSpan({ op: 'http.server', name: 'WebUI ' + name }, async (span) => {
                await next();
                Sentry.setHttpStatus(span, c.res.status);
                if (c.error) Sentry.captureException(c.error);
                if (c.req.method === 'POST' || c.res.status >= 500) {
                    const attributes = { section: name, status: c.res.status };
                    Sentry.metrics.count('console.requests', 1, { attributes });
                    Sentry.logger[c.res.status >= 500 ? 'error' : 'info'](
                        'Console request',
                        attributes,
                    );
                }
            }),
        );
    };
    return {
        middleware,
        close: async () => {
            unsubscribe();
            await client.close(1500);
        },
    };
}
