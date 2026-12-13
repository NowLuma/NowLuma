import * as Sentry from '@sentry/react';
import { diagnosticCollection, sourceFile } from '@nowluma/common/telemetry';
import type { ReportingSettings } from './preferences';

// Replay installs page-lifetime listeners and only supports one SDK instance per page.
let monitor: ReturnType<typeof createMonitor> | undefined;
const sessionRate = 0.02;

export function startMonitoring(settings: ReportingSettings) {
    monitor ??= createMonitor(settings);
    if (!monitor) return;
    if (!monitor.matches(settings)) {
        monitor.stop();
        return;
    }
    monitor.resume();
    return monitor;
}

function createMonitor({
    dsn,
    release,
    environment,
    appVersion,
    deployment,
    installationId,
}: ReportingSettings) {
    let active = true;
    let form: Awaited<ReturnType<typeof widget.createForm>> | undefined;
    const rate = environment === 'production' ? 0.1 : 1;
    const tags = { app_version: appVersion, deployment, platform: navigator.platform };
    const replay = Sentry.replayIntegration({
        maskAllInputs: true,
        maskAllText: true,
        blockAllMedia: true,
        networkCaptureBodies: false,
        block: [
            'iframe',
            'canvas',
            'video',
            '[contenteditable]',
            '[data-sentry-block]',
            'pre',
            'code',
        ],
        maskAttributes: [
            'title',
            'alt',
            'aria-label',
            'placeholder',
            'href',
            'src',
            'value',
            'data-uin',
        ],
        beforeAddRecordingEvent: (event) => (event.type === 5 ? null : event),
    });
    // Sentry's shadow root defines its own --foreground and --background.
    const feedbackTheme = {
        foreground: 'var(--popover-foreground)',
        background: 'var(--popover)',
        accentForeground: 'var(--primary-foreground)',
        accentBackground: 'var(--primary)',
        successColor: 'var(--success)',
        errorColor: 'var(--destructive)',
        outline: '2px solid var(--ring)',
    };
    const widget = Sentry.feedbackIntegration({
        autoInject: false,
        themeDark: feedbackTheme,
        themeLight: feedbackTheme,
        showName: false,
        showEmail: false,
        enableScreenshot: false,
    });
    const client = Sentry.init({
        dsn: dsn ?? undefined,
        release,
        environment,
        dataCollection: diagnosticCollection,
        initialScope: {
            user: { id: installationId ?? undefined },
            tags,
        },
        integrations: [
            Sentry.browserTracingIntegration({
                beforeStartSpan: (options) => ({ ...options, name: 'NowLuma console' }),
                shouldCreateSpanForRequest: () => false,
            }),
            Sentry.browserProfilingIntegration(),
            replay,
            widget,
        ],
        tracePropagationTargets: [],
        tracesSampleRate: rate,
        profileLifecycle: 'trace',
        profileSessionSampleRate: rate,
        replaysSessionSampleRate: sessionRate,
        replaysOnErrorSampleRate: 1,
        beforeBreadcrumb: () => null,
        beforeSend(event) {
            if (!active) return null;
            event.user = installationId ? { id: installationId } : undefined;
            delete event.request;
            delete event.extra;
            delete event.breadcrumbs;
            delete event.message;
            delete event.transaction;
            event.tags = tags;
            for (const image of event.debug_meta?.images ?? []) {
                if (image.code_file) image.code_file = sourceFile(image.code_file);
            }
            if (event.contexts)
                event.contexts = {
                    trace: event.contexts.trace,
                    browser: event.contexts.browser,
                    os: event.contexts.os,
                };
            for (const ex of event.exception?.values ?? []) {
                ex.value = 'NowLuma console error';
                if (!/^[A-Za-z]{0,48}Error$/.test(ex.type ?? '')) ex.type = 'Error';
                delete ex.mechanism?.data;
                for (const frame of ex.stacktrace?.frames ?? []) {
                    if (frame.filename) frame.filename = sourceFile(frame.filename);
                    delete frame.abs_path;
                    delete frame.vars;
                }
            }
            return event;
        },
        beforeSendLog: (log) => (active ? log : null),
        beforeSendMetric: (metric) => (active ? metric : null),
        beforeSendSpan(span) {
            span.name = 'NowLuma console';
            for (const key of Object.keys(span.attributes ?? {})) {
                if (!/^(?:sentry\.(?:op|origin)|browser\.|measurements\.|webvital\.)/.test(key))
                    delete span.attributes[key];
            }
            return span;
        },
        transport(options) {
            const transport = Sentry.makeFetchTransport(options);
            return {
                ...transport,
                send: (envelope) => (active ? transport.send(envelope) : Promise.resolve({})),
            };
        },
    });
    if (!client) return;
    Sentry.logger.info('Console monitoring started');
    Sentry.metrics.count('console.opened', 1);
    return {
        matches(next: ReportingSettings) {
            return (
                next.dsn === dsn &&
                next.installationId === installationId &&
                next.release === release &&
                next.environment === environment &&
                next.deployment === deployment
            );
        },
        resume() {
            if (active) return;
            active = true;
            client.getOptions().enabled = true;
            Sentry.setUser({ id: installationId ?? undefined });
            if (Math.random() < sessionRate) replay.start();
            else replay.startBuffering();
        },
        report: Sentry.reactErrorHandler(),
        async openFeedback(chinese: boolean) {
            const dialog = await widget.createForm(
                chinese
                    ? {
                          formTitle: '反馈问题',
                          messageLabel: '问题描述',
                          isRequiredLabel: '必填',
                          messagePlaceholder: '发生了什么？请省略账号、密码和聊天内容。',
                          errorEmptyMessageText: '请填写问题描述。',
                          errorNoClientText: '反馈服务暂时不可用。',
                          errorTimeoutText: '发送超时，请重试。',
                          errorForbiddenText: '反馈服务未接受当前站点的请求。',
                          errorGenericText: '发送失败，请稍后重试。',
                          submitButtonLabel: '发送反馈',
                          cancelButtonLabel: '取消',
                          successMessageText: '反馈已发送',
                      }
                    : {
                          formTitle: 'Report a problem',
                          submitButtonLabel: 'Send feedback',
                          messagePlaceholder:
                              'What happened? Leave out account details, passwords and messages.',
                      },
            );
            if (active) {
                form?.removeFromDom();
                form = dialog;
                form.appendToDom();
                form.open();
            }
        },
        stop() {
            if (!active) return;
            active = false;
            client.getOptions().enabled = false;
            Sentry.setUser(null);
            void replay.stop({ flush: false });
            form?.removeFromDom();
            form = undefined;
            void client.flush(1000);
        },
    };
}
