import { normalizeOneBotConfig } from '@/lib/onebot-config';
import { positiveId, validQqLabel } from '@nowluma/common/qq-windows';
import { DemoWindows, type DemoWindow } from './windows';
import { assertKernelChoiceInput } from '@/lib/api/kernel';
import type { KernelSelection } from '@/lib/api/types';
import { normalizeUpdateSourceConfig } from '@nowluma/common/update-source';
import type { UpdateSourceConfig } from '@nowluma/common/update-source';
import { APP_VERSION, ALL_ACCOUNTS_CONFIRMATION } from '@/types';
import type {
    AdapterStatus,
    DebugInvokeResult,
    AccountConnections,
    GlobalSettings,
    LogEntry,
    LogLevel,
    NotificationDeliveryRecord,
    NotificationsConfig,
    OneBotConfig,
    StorageCleanupRequest,
    StorageOverviewResponse,
    SystemSettings,
    SystemSettingsPatch,
    UiConfig,
} from '@/types';
import {
    DEMO_DESKTOP_URL,
    DEMO_NEW_PASSWORD,
    DEMO_PASSWORD,
    DEMO_TOTP,
    DEMO_UIN,
    demoActions,
    demoKernelCatalog,
    demoLog,
    demoStorage,
    demoSystem,
    demoSystemSettings,
    demoUi,
} from './fixtures';
import type { TutorialText } from './tutorial-lessons';
import type { TutorialLanguage } from './tutorial-options';

export type DemoScenario = 'setup' | 'ready' | 'offline' | 'failure';
export type TutorialBaseline = 'clean' | 'detected' | 'ready' | 'offline';
type TutorialEvidence = {
    configSaved: boolean;
    appearanceSaved: boolean;
    serviceSaved: boolean;
    storageSaved: boolean;
    backupExported: boolean;
    traceExported: boolean;
    sentMessageId: number | null;
    inspectedMessageId: number | null;
    failedWrite: boolean;
};
type Body = Record<string, unknown>;
type Feed = { path: string; send: (data: unknown) => void; close: () => void };

type DemoRequest = {
    path: string;
    method: string;
    url: URL;
    headers: Headers;
    raw: BodyInit | null | undefined;
    body: Body;
    signal: AbortSignal | null | undefined;
};

type DemoState = {
    generation: number;
    token: string | null;
    password: string;
    consent: boolean;
    mustChange: boolean;
    totpEnabled: boolean;
    totpPending: boolean;
    recoveryCodes: string[];
    windows: DemoWindows;
    kernelSelections: Map<string, KernelSelection>;
    ui: UiConfig;
    settings: SystemSettings;
    hasCert: boolean;
    storage: StorageOverviewResponse;
    notifications: NotificationsConfig;
    recent: NotificationDeliveryRecord[];
    globalConfig: GlobalSettings;
    sources: UpdateSourceConfig;
    updatePhase: 'idle' | 'ready' | 'restarting';
    logLevel: LogLevel;
    logs: LogEntry[];
    nextMessageId: number;
    feeds: Set<Feed>;
    listeners: Set<() => void>;
    scenario: DemoScenario;
    telemetryEnabled?: boolean;
    failNextMutation: boolean;
    backgroundUrl: string | null;
    notice: TutorialText;
    tutorial: TutorialEvidence;
};

class DemoRequestError extends Error {
    status: number;
    notice?: TutorialText;

    constructor(message: string, status: number, notice?: TutorialText) {
        super(message);
        this.status = status;
        this.notice = notice;
    }
}

function object(value: unknown): Body {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('DEMO: Expected a JSON object');
    }

    return value as Body;
}

function parseDemoConfig(value: unknown) {
    const raw = object(value);

    if (raw.networks !== undefined) {
        const networks = object(raw.networks);

        for (const kind of ['httpServers', 'httpClients', 'wsServers', 'wsClients']) {
            const list = networks[kind];

            if (list === undefined) {
                continue;
            }

            if (!Array.isArray(list) || list.length > 16) {
                throw new Error('DEMO: Invalid adapter list');
            }

            for (const item of list) {
                const network = object(item);

                if (typeof network.name !== 'string' || !network.name.trim()) {
                    throw new Error('DEMO: Adapter name required');
                }

                if (kind.endsWith('Servers')) {
                    if (
                        !Number.isInteger(network.port) ||
                        Number(network.port) < 0 ||
                        Number(network.port) > 65535
                    ) {
                        throw new Error('DEMO: Invalid adapter port');
                    }
                } else if (typeof network.url !== 'string' || !network.url.trim()) {
                    throw new Error('DEMO: Adapter URL required');
                }
            }
        }
    }

    return normalizeOneBotConfig(raw);
}

function validateDemoShape(value: unknown, sample: unknown): void {
    if (Array.isArray(sample)) {
        if (!Array.isArray(value) || value.length > 1000) {
            throw new Error('DEMO: Invalid array');
        }

        if (sample.length) {
            value.forEach((item) => validateDemoShape(item, sample[0]));
        }
    } else if (sample !== null && typeof sample === 'object') {
        const payload = object(value);

        for (const [key, expected] of Object.entries(sample)) {
            validateDemoShape(payload[key], expected);
        }
    } else if (
        typeof value !== typeof sample ||
        (typeof value === 'number' && !Number.isFinite(value))
    ) {
        throw new Error('DEMO: Invalid field type');
    }
}

const DEMO_NOTIFICATION_SHAPE = {
    version: 1,
    debounceSeconds: 10,
    channels: [{ id: '', name: '', url: '', bodyTemplate: '', enabled: true }],
};
const DEMO_GLOBAL_SHAPE = {
    rkey: { fallbackServers: [''] },
    musicSignUrl: '',
    videoUploadConcurrency: 2,
};

function parseUiUpdate(current: UiConfig, body: Body): UiConfig {
    const next: UiConfig = {
        ...current,
        appearance: {
            ...current.appearance,
            ...(body.appearance ? object(body.appearance) : {}),
        },
        layout: { ...current.layout, ...(body.layout ? object(body.layout) : {}) },
        pages: { ...current.pages, ...(body.pages ? object(body.pages) : {}) },
    };
    validateDemoShape(next, demoUi());
    // Custom CSS is never evaluated by the static practice site.
    next.appearance.customCss = '';
    return next;
}

function parseSettingsUpdate(current: SystemSettings, body: Body): SystemSettings {
    if (
        body.webuiPort !== undefined &&
        (!Number.isInteger(body.webuiPort) ||
            Number(body.webuiPort) < 1 ||
            Number(body.webuiPort) > 65535)
    ) {
        throw new Error('Invalid port');
    }

    const settings = { ...current, ...(body as SystemSettingsPatch) };
    validateDemoShape(settings, demoSystemSettings());
    return settings;
}

function parseBackup(body: Body): {
    config: OneBotConfig;
    additional: Map<string, OneBotConfig>;
    ui: UiConfig;
    settings: SystemSettings;
    globalConfig: GlobalSettings;
    notifications: NotificationsConfig;
} {
    const backup = object(body.backup);

    if (backup.demo !== true || backup.version !== 1 || body.restoreCredentials === true) {
        throw new Error('Choose a simulator backup and turn off credential restoration');
    }

    const config = parseDemoConfig(backup.config);
    const additional = new Map(
        Object.entries(object(backup.additional ?? {})).map(
            ([uin, value]) => [uin, parseDemoConfig(value)] as const,
        ),
    );
    const ui = object(backup.ui);

    if (!ui.appearance || !ui.layout || !ui.pages) {
        throw new Error('Incomplete backup');
    }

    const settings = object(backup.settings);
    const globalConfig = object(backup.globalConfig);
    const notifications = object(backup.notifications);
    validateDemoShape(ui, demoUi());
    validateDemoShape(settings, demoSystemSettings());
    validateDemoShape(globalConfig, DEMO_GLOBAL_SHAPE);
    validateDemoShape(notifications, DEMO_NOTIFICATION_SHAPE);
    return {
        config,
        additional,
        ui: structuredClone(ui) as unknown as UiConfig,
        settings: settings as unknown as SystemSettings,
        globalConfig: globalConfig as unknown as GlobalSettings,
        notifications: notifications as unknown as NotificationsConfig,
    };
}

function parseNotificationsUpdate(current: NotificationsConfig, body: Body): NotificationsConfig {
    if (!Array.isArray(body.channels) || body.channels.length > 16) {
        throw new Error('Invalid channels');
    }

    const config = { ...current, ...body };
    validateDemoShape(config, DEMO_NOTIFICATION_SHAPE);
    return config;
}

function parseGlobalConfigUpdate(current: GlobalSettings, body: Body): GlobalSettings {
    const config = { ...current, ...body };
    validateDemoShape(config, DEMO_GLOBAL_SHAPE);
    return config;
}

function validateStorageLimits(body: Body): void {
    for (const field of ['logMaxTotalMb', 'logRetainDays'] as const) {
        if (
            body[field] !== undefined &&
            (!Number.isFinite(body[field]) || Number(body[field]) < 0)
        ) {
            throw new Error('Invalid storage limit');
        }
    }
}

async function readDemoRequest(input: RequestInfo | URL, init: RequestInit): Promise<DemoRequest> {
    if (init.signal?.aborted) {
        throw new DOMException('DEMO request aborted', 'AbortError');
    }

    const request = input instanceof Request ? input : null;
    const origin = typeof location === 'undefined' ? 'https://demo.invalid' : location.origin;
    const url = new URL(request?.url ?? String(input), origin);

    if (url.origin !== origin) {
        throw new DemoRequestError('DEMO: External URLs are blocked', 403, {
            zh: `请在模拟器中访问页面：${url.origin}`,
            en: `External address: ${url.origin}`,
        });
    }

    if (!url.pathname.startsWith('/api/')) {
        throw new DemoRequestError(`DEMO: Unsupported API path ${url.pathname}`, 404, {
            zh: `未知页面：${url.pathname}`,
            en: `Unknown page: ${url.pathname}`,
        });
    }

    const method = (init.method ?? request?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers ?? request?.headers);
    const raw = init.body ?? (request && method !== 'GET' ? await request.text() : undefined);

    if (typeof raw === 'string' && raw.length > 2_000_000) {
        throw new DemoRequestError('DEMO: Request too large', 413);
    }

    const body = typeof raw === 'string' && raw ? object(JSON.parse(raw)) : {};
    return {
        path: url.pathname,
        method,
        url,
        headers,
        raw,
        body,
        signal: init.signal ?? request?.signal,
    };
}

function json(value: unknown, status = 200): Response {
    return new Response(JSON.stringify(value), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

function fakeError(message: string, status = 400): Response {
    return json({ success: false, message, code: 'DEMO_ERROR' }, status);
}

// Single owner for every simulated field; construction and reset both start here.
function createDemoState(): DemoState {
    return {
        generation: 0,
        token: null,
        password: DEMO_PASSWORD,
        consent: false,
        mustChange: true,
        totpEnabled: false,
        totpPending: false,
        recoveryCodes: ['DEMO-RECOVERY-0001', 'DEMO-RECOVERY-0002'],
        windows: new DemoWindows(),
        kernelSelections: new Map(),
        ui: demoUi(),
        settings: demoSystemSettings(),
        hasCert: false,
        storage: demoStorage(),
        notifications: {
            version: 1,
            debounceSeconds: 10,
            channels: [
                {
                    id: 'demo-webhook',
                    name: 'DEMO webhook',
                    type: 'webhook',
                    url: 'https://demo.invalid/webhook',
                    bodyTemplate: '{"text":"DEMO {nickname} {event}"}',
                    enabled: true,
                },
            ],
        },
        recent: [],
        globalConfig: {
            rkey: { fallbackServers: ['https://demo.invalid/rkey'] },
            musicSignUrl: '',
            videoUploadConcurrency: 2,
        },
        sources: {
            mode: 'direct',
            mirror: '',
            mirrors: ['https://demo.invalid/mirror'],
        },
        updatePhase: 'idle',
        logLevel: 'info',
        logs: [
            demoLog(1, 'DEMO: Sample console started'),
            demoLog(2, 'DEMO HTTP · 127.0.0.1:3000'),
        ],
        nextMessageId: 101,
        feeds: new Set(),
        listeners: new Set(),
        scenario: 'setup',
        failNextMutation: false,
        backgroundUrl: null,
        notice: { zh: '输入示例密码登录。', en: 'Sign in with the sample password.' },
        tutorial: {
            configSaved: false,
            appearanceSaved: false,
            serviceSaved: false,
            storageSaved: false,
            backupExported: false,
            traceExported: false,
            sentMessageId: null,
            inspectedMessageId: null,
            failedWrite: false,
        },
    };
}

// Only the native lesson stages a sample download. Docker commands are copyable.
const NATIVE_DEMO_UPDATE = '99.0.0-demo';

// All effects stay in this instance. There is deliberately no real fetch fallback.
export class DemoApi {
    private state = createDemoState();
    private revision = 0;
    private readonly chapterLanguage?: TutorialLanguage;
    private readonly native: boolean;

    constructor(chapterLanguage?: TutorialLanguage, native = false) {
        this.chapterLanguage = chapterLanguage;
        this.native = native;

        if (native) {
            this.state.settings.vncUrl = '';
        }
    }

    private text(zh: string, en: string) {
        const language =
            this.chapterLanguage ??
            (typeof document !== 'undefined' ? document.documentElement.lang : 'en');
        return language?.startsWith('zh') ? zh : en;
    }

    desktop(id?: number) {
        const { slots } = this.state.windows;
        const slot =
            id === undefined
                ? (slots.find((item) => item.process && !item.process.account) ??
                  slots.find((item) => item.process))
                : slots.find((item) => item.id === id);

        if (!slot?.process) {
            return null;
        }

        return {
            id: slot.id,
            title: slot.label || `QQ ${slot.id}`,
            pid: slot.process.pid,
            account: slot.account,
            online: slot.online,
        };
    }

    get tutorialRevision() {
        return this.revision;
    }

    get tutorialSnapshot() {
        return {
            ...this.summary,
            ...this.state.tutorial,
            kernelAccepted: this.canLoadKernel(DEMO_UIN),
            secondPid: this.state.windows.slots[1]?.process?.pid,
            secondScanned: !!this.state.windows.slots[1]?.process?.account,
            secondOnline: this.state.windows.slots[1]?.online === true,
            logLevel: this.state.logLevel,
            logRetainDays: this.state.storage.settings.saved.logRetainDays,
            logsBytes: this.state.storage.snapshot.logs.totalBytes,
            cleanupScope: this.state.storage.lastCleanup?.scope ?? null,
            motionDisabled: this.state.ui.appearance.disableMotion,
            webuiPort: this.state.settings.webuiPort,
        };
    }

    // A disclosed teaching fixture, not an auth bypass in the production client.
    // Even ready fixtures never create or pre-check an account risk selection.
    resetTutorial(baseline: TutorialBaseline): string | null {
        this.reset();

        if (baseline === 'clean') {
            return null;
        }

        this.state.token = `demo-tutorial-${++this.state.generation}`;
        this.state.consent = true;
        this.state.mustChange = false;
        const primary = this.state.windows.primary;
        const process = primary.process!;
        process.account = primary.account;

        if (baseline === 'ready' || baseline === 'offline') {
            const online = baseline === 'ready';
            primary.process = {
                ...process,
                injected: true,
                connected: online,
                loggedIn: online,
                uin: DEMO_UIN,
                status: online ? 'online' : 'disconnected',
                error: online
                    ? ''
                    : this.text('QQ 已离线，请打开 QQ 重新登录。', 'Open QQ and sign in again.'),
            };

            if (!online) {
                this.addLog(primary.process.error, 'error');
            }
        }

        this.emitState();
        this.announce({ zh: '示例会话已就绪。', en: 'Sample session ready.' });
        return this.state.token;
    }

    subscribe = (listener: () => void) => {
        this.state.listeners.add(listener);

        return () => {
            this.state.listeners.delete(listener);
        };
    };

    get examplePassword() {
        return this.state.password;
    }

    get summary() {
        return {
            authenticated: this.state.token !== null,
            consent: this.state.consent,
            mustChange: this.state.mustChange,
            scanned: !!this.state.windows.primary.process?.account,
            online: this.state.windows.primary.online,
            stopped: this.state.windows.primary.process?.manualStopped === true,
            messages: this.state.windows.primary.messages.size,
        };
    }

    get scenario() {
        return this.state.scenario;
    }

    set scenario(scenario: DemoScenario) {
        this.state.scenario = scenario;
    }

    get failNextMutation() {
        return this.state.failNextMutation;
    }

    set failNextMutation(fail: boolean) {
        this.state.failNextMutation = fail;
    }

    get backgroundUrl() {
        return this.state.backgroundUrl;
    }

    set backgroundUrl(url: string | null) {
        this.state.backgroundUrl = url;
    }

    get notice() {
        return this.state.notice;
    }
    reset() {
        this.closeFeeds();

        if (this.state.backgroundUrl) {
            URL.revokeObjectURL(this.state.backgroundUrl);
        }

        const { feeds, listeners, generation } = this.state;
        this.state = {
            ...createDemoState(),
            generation: generation + 1,
            feeds,
            listeners,
        };

        if (this.native) {
            this.state.settings.vncUrl = '';
        }

        this.announce({ zh: '练习已重置。', en: 'Practice reset.' });
    }

    setScenario(scenario: DemoScenario) {
        if (scenario === 'setup') {
            this.reset();
            return;
        }

        this.state.scenario = scenario;
        const { windows } = this.state;
        const { primary } = windows;

        if (!primary.process && scenario !== 'failure') {
            windows.start(primary);
        }

        if (scenario === 'ready') {
            this.state.consent = true;
            this.state.mustChange = false;
            this.scan(1);
            const canLoad = this.canLoadKernel(DEMO_UIN);
            primary.process = {
                ...primary.process!,
                injected: canLoad,
                connected: canLoad,
                loggedIn: canLoad,
                uin: canLoad ? DEMO_UIN : '',
                status: canLoad ? 'online' : 'available',
                manualStopped: false,
                error: '',
            };
        } else if (scenario === 'offline') {
            primary.process = {
                ...primary.process!,
                connected: false,
                loggedIn: false,
                status: 'disconnected',
                manualStopped: false,
                error: this.text('QQ 已离线，请打开 QQ 重新登录。', 'Open QQ and sign in again.'),
            };
        }

        if (scenario === 'failure') {
            this.closeFeeds();
        } else {
            this.emitState();
        }

        this.announce(
            scenario === 'failure'
                ? { zh: '已切换到接口错误场景。', en: 'API failure scenario selected.' }
                : scenario === 'offline'
                  ? { zh: '示例账号已离线。', en: 'Sample account is offline.' }
                  : { zh: '已选中示例账号。', en: 'Sample account selected.' },
        );
    }

    scan(id = 1) {
        const slot = this.state.windows.slots.find((item) => item.id === id);

        if (!slot?.process) {
            return;
        }

        slot.process.account = slot.account;
        const { uin } = slot.account;
        this.emitState();
        this.announce({
            zh: `已识别 QQ ${uin}，在进程列表里选择它，点「加载」。`,
            en: `QQ ${uin} detected. Select its process and choose Load.`,
        });
    }

    fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
        const state = this.state;

        try {
            const request = await readDemoRequest(input, init);

            if (this.state !== state) {
                throw new DOMException('DEMO request cancelled by reset', 'AbortError');
            }

            request.signal?.throwIfAborted();
            const response = this.handle(request);

            // Successful mutations and deliberate exports can change lesson evidence.
            // Reads/polls do not continuously rerender the guide.
            if (
                request.method !== 'GET' ||
                request.path === '/api/system/backup/export' ||
                request.path === '/api/logs/export/trace'
            ) {
                this.revision++;
                this.state.listeners.forEach((listener) => listener());
            }

            return response;
        } catch (error) {
            if (this.state !== state) {
                throw new DOMException('DEMO request cancelled by reset', 'AbortError');
            }

            if (error instanceof DOMException && error.name === 'AbortError') {
                throw error;
            }

            if (error instanceof DemoRequestError) {
                if (error.notice) {
                    this.announce(error.notice);
                }

                return fakeError(error.message, error.status);
            }

            return fakeError(`DEMO: ${error instanceof Error ? error.message : 'Invalid request'}`);
        }
    };

    private handle(request: DemoRequest): Response {
        const { path, method } = request;

        if (path === '/api/kernel/catalog' && method === 'GET') {
            return json(demoKernelCatalog());
        }

        if (path === '/api/ui/public' && method === 'GET') {
            return json({ appearance: this.state.ui.appearance });
        }

        if (path === '/api/login' && method === 'POST') {
            return this.login(request.body);
        }

        if (
            this.state.token === null ||
            request.headers.get('X-Nowluma-Token') !== this.state.token
        ) {
            return fakeError('DEMO: Login required', 401);
        }

        const auth = this.authRoute(request);

        if (auth) {
            return auth;
        }

        if (!this.state.consent || this.state.mustChange) {
            return fakeError(
                this.text('请先完成首次设置。', 'Finish the initial setup first.'),
                403,
            );
        }

        if (path === '/api/telemetry' && method === 'GET') {
            return this.telemetrySettings();
        }

        if (path === '/api/telemetry' && method === 'POST') {
            const { enabled } = object(request.body);

            if (typeof enabled !== 'boolean') {
                return fakeError('Expected a boolean setting', 400);
            }

            this.state.telemetryEnabled = enabled;
            return this.telemetrySettings();
        }

        if (this.state.scenario === 'failure') {
            return fakeError(
                this.text(
                    '当前场景为「接口错误」，请切换场景或重置模拟器。',
                    'Switch scenarios or reset the simulator to resume normal requests.',
                ),
                503,
            );
        }

        if (method !== 'GET' && this.state.failNextMutation) {
            this.state.failNextMutation = false;
            this.state.tutorial.failedWrite = true;
            this.addLog(this.text('保存失败，请重试。', 'Save failed. Try again.'), 'error');
            this.announce({ zh: '保存失败，请重试。', en: 'Save failed. Try again.' });
            return fakeError(
                this.text('模拟保存失败，请再试一次。', 'Simulated write failure. Try again.'),
                path.startsWith('/api/kernel/accounts/') ? 500 : 503,
            );
        }

        return (
            this.streamRoute(request) ??
            this.kernelRoute(request) ??
            this.processRoute(request) ??
            this.uiRoute(request) ??
            this.logRoute(request) ??
            this.updateRoute(request) ??
            this.systemRoute(request) ??
            this.storageRoute(request) ??
            this.notificationRoute(request) ??
            this.totpRoute(request) ??
            this.debugRoute(request) ??
            this.unhandled(path, method)
        );
    }

    private login(body: Body): Response {
        if (body.password !== this.state.password) {
            return fakeError(
                this.text(
                    `请填写示例密码：${this.state.password}`,
                    `Enter the sample password: ${this.state.password}`,
                ),
                401,
            );
        }

        if (
            this.state.totpEnabled &&
            body.totp !== DEMO_TOTP &&
            !this.state.recoveryCodes.includes(String(body.recoveryCode))
        ) {
            return body.totp || body.recoveryCode
                ? fakeError('DEMO: Invalid example second factor', 401)
                : json({ needsTotp: true });
        }

        if (body.recoveryCode) {
            this.state.recoveryCodes = this.state.recoveryCodes.filter(
                (code) => code !== body.recoveryCode,
            );
        }

        this.state.token = `demo-session-${++this.state.generation}`;
        this.announce({ zh: '已登录。', en: 'Signed in.' });
        return json({ token: this.state.token, mustChangePassword: this.state.mustChange });
    }

    private authRoute({ path, method, body }: DemoRequest): Response | null {
        if (path === '/api/logout' && method === 'POST') {
            this.state.token = null;
            this.closeFeeds();
            return json({ success: true });
        }

        if (path === '/api/status' && method === 'GET') {
            return json({ authenticated: true });
        }

        if (path === '/api/auth/state' && method === 'GET') {
            return json({ mustChangePassword: this.state.mustChange });
        }

        if (path === '/api/agreements' && method === 'GET') {
            const notice = (zh: string, en: string) =>
                this.chapterLanguage === 'zh'
                    ? zh
                    : this.chapterLanguage === 'en'
                      ? en
                      : `${zh}\n\n${en}`;
            return json({
                version: 'demo-v1',
                consentRequired: !this.state.consent,
                documents: [
                    {
                        id: 'eula',
                        title: notice('示例使用说明', 'Sample use notice'),
                        declaredVersion: 'DEMO',
                        effectiveDate: '2026-07-24',
                        text: notice(
                            '用示例账号练习 QQ 会话、机器人连接和日志查看。完成首次设置后，从「QQ 会话」开始。',
                            'Use the sample account to explore QQ sessions, bot connections, and logs. After setup, start in QQ sessions.',
                        ),
                    },
                    {
                        id: 'privacy',
                        title: notice('示例隐私说明', 'Sample privacy notice'),
                        declaredVersion: 'DEMO',
                        effectiveDate: '2026-07-24',
                        text: notice(
                            `练习数据保存在当前标签页。点「重置」或刷新页面可重新开始。\n\n- 访问密码：\`${DEMO_PASSWORD}\`\n- 新密码：\`${DEMO_NEW_PASSWORD}\`\n- 双重验证码：\`${DEMO_TOTP}\``,
                            `Practice data stays in this tab. Choose Reset or reload to start over.\n\n- Access password: \`${DEMO_PASSWORD}\`\n- New password: \`${DEMO_NEW_PASSWORD}\`\n- Verification code: \`${DEMO_TOTP}\``,
                        ),
                    },
                ],
            });
        }

        if (path === '/api/agreements/record-consent' && method === 'POST') {
            if (body.version !== 'demo-v1') {
                return json(
                    {
                        success: false,
                        currentVersion: 'demo-v1',
                        message: 'DEMO: Agreement version changed',
                    },
                    409,
                );
            }

            this.state.consent = true;
            return json({ success: true });
        }

        if (path === '/api/auth/check-strength' && method === 'POST') {
            const valid = body.password === DEMO_NEW_PASSWORD;
            return json({
                valid,
                rules: [
                    {
                        id: 'demo-only',
                        label: this.text(
                            `示例新密码：${DEMO_NEW_PASSWORD}`,
                            `Sample new password: ${DEMO_NEW_PASSWORD}`,
                        ),
                        ok: valid,
                    },
                ],
            });
        }

        if (path === '/api/auth/change-password' && method === 'POST') {
            if (
                body.oldPassword !== this.state.password ||
                body.newPassword !== DEMO_NEW_PASSWORD
            ) {
                return fakeError(
                    this.text(
                        `请填写示例新密码：${DEMO_NEW_PASSWORD}`,
                        `Use the sample new password: ${DEMO_NEW_PASSWORD}`,
                    ),
                );
            }

            this.state.password = DEMO_NEW_PASSWORD;
            this.state.mustChange = false;
            this.state.token = `demo-session-${++this.state.generation}`;
            this.closeFeeds();
            return json({ success: true, requireRelogin: false, token: this.state.token });
        }

        return null;
    }

    private streamRoute({ path, method, signal }: DemoRequest): Response | null {
        if (
            ['/api/state/stream', '/api/logs/stream', '/api/debug/stream'].includes(path) &&
            method === 'GET'
        ) {
            return this.stream(path, signal);
        }

        return null;
    }

    private canLoadKernel(uin: string): boolean {
        const selection = this.state.kernelSelections.get(uin);
        return (
            selection?.kernel === 'compat' &&
            selection.riskAccepted &&
            selection.riskVersion === demoKernelCatalog().riskVersion
        );
    }

    private kernelRoute({ path, method, body }: DemoRequest): Response | null {
        const match = path.match(/^\/api\/kernel\/accounts\/([^/]+)$/);

        if (!match) {
            return null;
        }

        const uin = decodeURIComponent(match[1]);

        if (!this.state.windows.byUin(uin)) {
            return fakeError('DEMO: Unknown account', 400);
        }

        if (method === 'GET') {
            return json({
                selection: this.state.kernelSelections.get(uin) ?? null,
                options: demoKernelCatalog().options,
                canLoad: this.canLoadKernel(uin),
            });
        }

        if (method === 'POST') {
            assertKernelChoiceInput(body);

            if (body.kernel === 'rewrite') {
                return fakeError(
                    this.text('请使用兼容内核。', 'Choose the compatibility kernel.'),
                    409,
                );
            }

            if (!body.riskAccepted) {
                return fakeError('必须主动确认兼容内核风险', 400);
            }

            if (body.riskVersion !== demoKernelCatalog().riskVersion) {
                return fakeError('风险说明版本已更新，请重新阅读并确认', 409);
            }

            const selection: KernelSelection = { ...body, acceptedAt: new Date().toISOString() };
            this.state.kernelSelections.set(uin, selection);
            return json({ success: true, selection, canLoad: true });
        }

        return fakeError('DEMO: Unsupported kernel method', 405);
    }

    private windowRoute({ path, method, body }: DemoRequest): Response | null {
        const { windows } = this.state;

        if (method === 'GET' && path === '/api/processes/instances') {
            return json({ instances: windows.slots.map((slot) => slot.info) });
        }

        if (method !== 'POST') {
            return null;
        }

        if (path === '/api/processes/launch') {
            const { id, process } = windows.launch();
            this.emitState();
            return json({ id, pid: process!.pid }, 202);
        }

        const match = path.match(/^\/api\/processes\/instances\/([^/]+)\/(start|stop|rename)$/);

        if (!match) {
            return null;
        }

        const id = Number(match[1]);

        if (!positiveId(id) || String(id) !== match[1]) {
            return fakeError('Invalid window ID');
        }

        const slot = windows.slots.find((item) => item.id === id);

        if (!slot) {
            return fakeError(this.text('找不到这个 QQ 窗口', 'Window not found'), 404);
        }

        const action = match[2];

        if (action === 'rename') {
            if (!validQqLabel(body.label)) {
                return fakeError(this.text('窗口名称无效', 'Invalid window name'));
            }

            slot.label = body.label.trim();
        } else if (action === 'start' && !slot.process) {
            const result = windows.start(slot);
            this.emitState();
            return json(result, 202);
        } else if (action === 'stop' && slot.process && slot.process.pid === body.pid) {
            slot.stop();
        } else {
            return fakeError(
                this.text('窗口状态已变化，请刷新后重试', 'Refresh the window list and try again.'),
                409,
            );
        }

        this.emitState();
        return json({ success: true });
    }

    private processRoute(request: DemoRequest): Response | null {
        const { path, method, body } = request;
        const { windows } = this.state;

        if (!this.native) {
            const response = this.windowRoute(request);

            if (response) {
                return response;
            }
        }

        if (path === '/api/processes' && method === 'GET') {
            return json({ list: windows.processes });
        }

        if (path === '/api/qq-list' && method === 'GET') {
            return json({ list: this.accounts() });
        }

        if (path === '/api/connections' && method === 'GET') {
            return json({ list: this.connections() });
        }

        const processAction = path.match(/^\/api\/processes\/(\d+)\/(load|unload|refresh)$/);

        if (processAction && method === 'POST') {
            const slot = windows.slots.find(
                (item) => item.process?.pid === Number(processAction[1]),
            );

            if (!slot?.process) {
                return fakeError('DEMO: Unknown process', 404);
            }

            const action = processAction[2];
            const process = slot.process;

            if (action === 'refresh' && (process.manualStopped || slot.online)) {
                return json({ success: true, process });
            }

            const connecting = action !== 'unload';

            if (connecting) {
                if (!process.account) {
                    return fakeError(
                        this.text(
                            '点「打开窗口」，再点「模拟扫码」。',
                            'Open the window and simulate a scan first.',
                        ),
                        409,
                    );
                }

                if (!this.canLoadKernel(process.account.uin)) {
                    return fakeError(
                        this.text('请先确认接入这个 QQ 账号。', 'Confirm this QQ account first.'),
                        409,
                    );
                }
            }

            const { uin } = slot.account;
            slot.process = {
                ...process,
                injected: connecting,
                connected: connecting,
                loggedIn: connecting,
                uin: connecting ? uin : '',
                status: connecting ? 'online' : 'available',
                manualStopped: !connecting,
                error: '',
            };
            this.emitState();
            const notice = connecting
                ? { zh: `QQ ${uin} 已接入。`, en: `QQ ${uin} connected.` }
                : { zh: `QQ ${uin} 已断开。`, en: `QQ ${uin} disconnected.` };
            this.addLog(this.text(notice.zh, notice.en), 'success', uin);
            this.announce(notice);
            return json({ success: true, process: slot.process });
        }

        const configAccount = path.match(/^\/api\/config\/([^/]+)$/);

        if (configAccount) {
            const slot = windows.byUin(decodeURIComponent(configAccount[1]));

            if (!slot) {
                return fakeError('DEMO: Unknown account', 404);
            }

            if (method === 'GET') {
                return json({ config: slot.config });
            }

            if (method === 'POST') {
                slot.config = parseDemoConfig(body);

                if (slot === windows.primary) {
                    this.state.tutorial.configSaved = true;
                }

                this.emitState();
                const notice = { zh: '账号配置已保存。', en: 'Account settings saved.' };
                const message = this.text(notice.zh, notice.en);
                this.addLog(message, 'success', slot.account.uin);
                this.announce(notice);
                return json({
                    config: slot.config,
                    saved: true,
                    applied: slot.online,
                    online: slot.online,
                    errors: [],
                    message,
                });
            }
        }

        return null;
    }

    private uiRoute({ path, method, body, raw }: DemoRequest): Response | null {
        if (path === '/api/ui') {
            if (method === 'POST') {
                this.state.ui = parseUiUpdate(this.state.ui, body);

                if (body.appearance) {
                    this.state.tutorial.appearanceSaved = true;
                }
            } else if (method !== 'GET') {
                return fakeError('DEMO: Unsupported UI method', 405);
            }

            return json({ ...(method === 'POST' ? { success: true } : {}), config: this.state.ui });
        }

        if (path === '/api/ui/background' && (method === 'POST' || method === 'DELETE')) {
            if (this.state.backgroundUrl) {
                URL.revokeObjectURL(this.state.backgroundUrl);
            }

            this.state.backgroundUrl = null;

            if (method === 'POST') {
                const file = raw instanceof FormData ? raw.get('file') : null;

                if (
                    !(file instanceof Blob) ||
                    !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) ||
                    file.size > 8 * 1024 ** 2
                ) {
                    return fakeError('DEMO: Choose PNG/JPEG/WebP/GIF up to 8 MiB');
                }

                this.state.backgroundUrl = URL.createObjectURL(file);
            }

            this.state.ui.appearance.background = {
                ...this.state.ui.appearance.background,
                hasImage: !!this.state.backgroundUrl,
                imageVersion: this.state.ui.appearance.background.imageVersion + 1,
            };
            return json({ config: this.state.ui });
        }

        return null;
    }

    private logRoute({ path, method, url, body }: DemoRequest): Response | null {
        if (path === '/api/logs' && method === 'GET') {
            return json({
                list: this.state.logs.slice(
                    -Math.min(1000, Math.max(1, Number(url.searchParams.get('limit') ?? 500))),
                ),
            });
        }

        if (path === '/api/logs/level' && (method === 'GET' || method === 'POST')) {
            const levels: LogLevel[] = ['trace', 'debug', 'info', 'success', 'warn', 'error'];

            if (method === 'POST') {
                if (!levels.includes(body.level as LogLevel)) {
                    return fakeError('DEMO: Invalid log level');
                }

                this.state.logLevel = body.level as LogLevel;
            }

            return json({ level: this.state.logLevel, levels });
        }

        if (path === '/api/logs/export/trace' && method === 'GET') {
            this.state.tutorial.traceExported = true;
            return new Response(this.state.logs.map((log) => log.line).join('\n'), {
                headers: { 'Content-Disposition': 'attachment; filename="DEMO-trace.log"' },
            });
        }

        return null;
    }

    private telemetrySettings(): Response {
        return json({
            enabled: this.state.consent && (this.state.telemetryEnabled ?? true),
            dsn: null,
            release: APP_VERSION,
            environment: 'demo',
            appVersion: APP_VERSION,
            deployment: this.native ? 'native' : 'docker',
            installationId: null,
        });
    }

    private updateRoute({ path, method, body }: DemoRequest): Response | null {
        if (!path.startsWith('/api/update/')) {
            return null;
        }

        if (path === '/api/update/check' && method === 'GET') {
            return json({
                current: APP_VERSION,
                latest: this.native ? NATIVE_DEMO_UPDATE : APP_VERSION,
                hasUpdate: this.native,
                htmlUrl: null,
                notes: this.native
                    ? this.text(
                          '优化窗口切换与启动速度。',
                          'Faster startup and smoother window switching.',
                      )
                    : null,
                publishedAt: null,
                checkedAt: Date.now(),
            });
        }

        if (path === '/api/update/sources' && (method === 'GET' || method === 'POST')) {
            if (method === 'POST') {
                this.state.sources = normalizeUpdateSourceConfig(body);
            }

            return json({
                config: this.state.sources,
                saved: true,
                applied: true,
                online: true,
                errors: [],
                message: 'DEMO: Update source saved.',
            });
        }

        if (path === '/api/update/sources/test' && method === 'POST') {
            const config = normalizeUpdateSourceConfig(body);
            return json({
                results: [...new Set([config.mirror, ...config.mirrors].filter(Boolean))].map(
                    (mirror) => ({
                        mirror,
                        available: true,
                        latencyMs: 12,
                        error: '',
                    }),
                ),
            });
        }

        if (!this.native) {
            const message = this.text('请在服务器上更新镜像', 'Update the image on the server.');

            if (path === '/api/update/status' && method === 'GET') {
                return json({
                    current: APP_VERSION,
                    phase: 'unavailable',
                    deployment: 'docker',
                    message,
                });
            }

            if (
                method === 'POST' &&
                ['/api/update/download', '/api/update/restart'].includes(path)
            ) {
                return fakeError(message, 409);
            }

            return null;
        }

        if (path === '/api/update/download' && method === 'POST') {
            this.state.updatePhase = 'ready';
        } else if (path === '/api/update/restart' && method === 'POST') {
            this.state.updatePhase = 'restarting';
        } else if (path !== '/api/update/status' || method !== 'GET') {
            return null;
        }

        return json({
            current: APP_VERSION,
            phase: this.state.updatePhase,
            ...(this.state.updatePhase === 'idle' ? {} : { version: NATIVE_DEMO_UPDATE }),
        });
    }

    private systemRoute({ path, method, body }: DemoRequest): Response | null {
        if (path === '/api/system' && method === 'GET') {
            const system = demoSystem();

            if (this.native && system.deployment) {
                system.deployment.mode = 'native';
                system.deployment.desktopAvailable = false;
                system.deployment.canLaunchQq = false;
                system.deployment.vncUrl = '';
            }

            return json(system);
        }

        if (path === '/api/system/settings' && (method === 'GET' || method === 'POST')) {
            if (method === 'POST') {
                this.state.settings = parseSettingsUpdate(this.state.settings, body);
                this.state.tutorial.serviceSaved = true;
                return json({ settings: this.state.settings, restartRequiredToApply: true });
            }

            return json({
                settings: this.state.settings,
                effective: {
                    vncPort: 0,
                    vncUrl: this.native ? '' : DEMO_DESKTOP_URL,
                    hookAutoLoad: this.state.settings.hookAutoLoad,
                },
                hasCert: this.state.hasCert,
                envOverrides: [],
                listeningPort: 5099,
                restartRequiredToApply: false,
            });
        }

        if (path === '/api/system/tls/cert' && (method === 'POST' || method === 'DELETE')) {
            if (
                method === 'POST' &&
                (body.cert !== 'DEMO CERTIFICATE' || body.key !== 'DEMO PRIVATE KEY')
            ) {
                return fakeError(
                    this.text(
                        '示例证书填 DEMO CERTIFICATE，私钥填 DEMO PRIVATE KEY。',
                        'Enter DEMO CERTIFICATE and DEMO PRIVATE KEY.',
                    ),
                );
            }

            this.state.hasCert = method === 'POST';
            return json({ success: true });
        }

        if (path === '/api/system/backup/export' && method === 'GET') {
            this.state.tutorial.backupExported = true;
            return json({
                demo: true,
                version: 1,
                config: this.state.windows.primary.config,
                additional: Object.fromEntries(
                    this.state.windows.slots
                        .slice(1)
                        .map((slot) => [slot.account.uin, slot.config]),
                ),
                ui: this.state.ui,
                settings: this.state.settings,
                globalConfig: this.state.globalConfig,
                notifications: this.state.notifications,
            });
        }

        if (path === '/api/system/backup/import' && method === 'POST') {
            const backup = parseBackup(body);
            this.state.windows.primary.config = backup.config;

            for (const [uin, config] of backup.additional) {
                const slot = this.state.windows.byUin(uin);

                if (slot && slot !== this.state.windows.primary) {
                    slot.config = config;
                }
            }

            this.state.ui = backup.ui;
            this.state.ui.appearance.customCss = '';
            this.state.settings = { ...this.state.settings, ...backup.settings };
            this.state.globalConfig = { ...this.state.globalConfig, ...backup.globalConfig };
            this.state.notifications = { ...this.state.notifications, ...backup.notifications };
            this.emitState();
            return json({
                success: true,
                transactionId: 'DEMO-memory-restore',
                restored: ['DEMO config', 'DEMO ui', 'DEMO settings'],
                skipped: ['credentials'],
                migrated: [],
                restartRequiredToApply: false,
            });
        }

        if (path === '/api/global-config' && (method === 'GET' || method === 'POST')) {
            if (method === 'POST') {
                this.state.globalConfig = parseGlobalConfigUpdate(this.state.globalConfig, body);
            }

            return json({ success: true, config: this.state.globalConfig });
        }

        return null;
    }

    private storageRoute({ path, method, body }: DemoRequest): Response | null {
        if (path === '/api/system/storage' && method === 'GET') {
            return json(this.state.storage);
        }

        if (path === '/api/system/storage/settings' && method === 'POST') {
            validateStorageLimits(body);
            this.state.storage.settings.saved = { ...this.state.storage.settings.saved, ...body };
            this.state.storage.settings.effective = { ...this.state.storage.settings.saved };
            this.state.tutorial.storageSaved = true;
            this.state.storage.snapshot.logs = {
                ...this.state.storage.snapshot.logs,
                maxTotalBytes: this.state.storage.settings.saved.logMaxTotalMb * 1024 ** 2,
                retainDays: this.state.storage.settings.saved.logRetainDays,
                perUinEnabled: this.state.storage.settings.saved.logPerUin,
            };
            return json({
                success: true,
                settings: this.state.storage.settings,
                status: this.state.storage.snapshot.logs,
                snapshot: this.state.storage.snapshot,
            });
        }

        if (path === '/api/system/storage/cleanup' && method === 'POST') {
            return this.cleanup(body);
        }

        return null;
    }

    private notificationRoute({ path, method, body }: DemoRequest): Response | null {
        if (path === '/api/notifications/config' && (method === 'GET' || method === 'POST')) {
            if (method === 'POST') {
                this.state.notifications = parseNotificationsUpdate(this.state.notifications, body);
            }

            return json({ success: true, config: this.state.notifications });
        }

        if (path === '/api/notifications/recent' && method === 'GET') {
            return json({ recent: this.state.recent });
        }

        if (path === '/api/notifications/test' && method === 'POST') {
            if (
                !this.state.notifications.channels.some((channel) => channel.id === body.channelId)
            ) {
                return fakeError('DEMO: Unknown notification channel', 404);
            }

            this.state.recent.unshift({
                time: Date.now(),
                uin: DEMO_UIN,
                event: 'online',
                channelId: String(body.channelId),
                ok: true,
                status: 200,
            });
            this.state.recent = this.state.recent.slice(0, 20);
            return json({
                success: true,
                message: this.text('示例通知已送达。', 'Sample notification delivered.'),
                status: 200,
            });
        }

        return null;
    }

    private totpRoute({ path, method, body }: DemoRequest): Response | null {
        if (path === '/api/auth/totp' && method === 'GET') {
            return json(
                this.state.totpEnabled
                    ? {
                          enabled: true,
                          remainingRecoveryCodes: this.state.recoveryCodes.length,
                          label: 'DEMO example only',
                      }
                    : { enabled: false },
            );
        }

        if (path === '/api/auth/totp/begin' && method === 'POST') {
            this.state.totpPending = true;
            return json({
                success: true,
                secret: 'JBSWY3DPEHPK3PXP',
                otpauthUrl: 'otpauth://totp/DEMO?secret=JBSWY3DPEHPK3PXP&issuer=DEMO',
                issuer: 'NowLuma DEMO',
                accountName: 'DEMO',
            });
        }

        if (path === '/api/auth/totp/confirm' && method === 'POST') {
            if (
                !this.state.totpPending ||
                body.password !== this.state.password ||
                body.code !== DEMO_TOTP
            ) {
                return fakeError('DEMO: Use example password and code 123456');
            }

            this.state.totpEnabled = true;
            this.state.totpPending = false;
            return json({ success: true, recoveryCodes: this.state.recoveryCodes });
        }

        if (
            ['/api/auth/totp/disable', '/api/auth/totp/recovery-codes'].includes(path) &&
            method === 'POST'
        ) {
            if (
                !this.state.totpEnabled ||
                body.password !== this.state.password ||
                (body.totp !== DEMO_TOTP &&
                    !this.state.recoveryCodes.includes(String(body.recoveryCode)))
            ) {
                return fakeError('DEMO: Invalid example second factor');
            }

            if (path.endsWith('/disable')) {
                this.state.totpEnabled = false;
            } else {
                this.state.recoveryCodes = ['DEMO-RECOVERY-0003', 'DEMO-RECOVERY-0004'];
            }

            return json({ success: true, recoveryCodes: this.state.recoveryCodes });
        }

        return null;
    }

    private debugRoute({ path, method, body, raw, signal }: DemoRequest): Response | null {
        if (path === '/api/debug/actions' && method === 'GET') {
            const actions = demoActions((zh, en) => this.text(zh, en));
            const categories = new Map<string, number>();

            for (const { category } of actions) {
                if (category) {
                    categories.set(category, (categories.get(category) ?? 0) + 1);
                }
            }

            return json({
                actions,
                categories: [...categories].map(([category, count]) => ({ category, count })),
            });
        }

        if (['/api/debug/invoke', '/api/debug/invoke-stream'].includes(path) && method === 'POST') {
            const slot = this.state.windows.byUin(body.uin);

            if (!slot) {
                return fakeError('DEMO: Unknown account', 404);
            }

            if (!slot.online) {
                return fakeError(
                    this.text('QQ 已离线，请重新登录。', 'Account offline. Sign in again.'),
                    409,
                );
            }

            const params = object(body.params);
            const result = this.invoke(slot, String(body.action), params);
            this.state.feeds.forEach((feed) => {
                if (feed.path === '/api/debug/stream') {
                    feed.send({
                        kind: 'action',
                        uin: slot.account.uin,
                        action: body.action,
                        params,
                        response: result,
                        ms: 1,
                    });
                }
            });

            if (path.endsWith('invoke-stream')) {
                return this.stream(path, signal, [result]);
            }

            return json(result);
        }

        if (path === '/api/debug/upload' && method === 'POST') {
            const file = raw instanceof FormData ? raw.get('file') : null;

            if (!(file instanceof Blob) || file.size > 8 * 1024 ** 2) {
                return fakeError('DEMO: Choose a file up to 8 MiB');
            }

            return json({
                status: 'ok',
                path: '/DEMO/memory/upload',
                size: file.size,
                message: this.text('已读取文件信息。', 'File details loaded.'),
            });
        }

        return null;
    }

    private announce(message: TutorialText) {
        this.state.notice = message;
        this.revision++;
        this.state.listeners.forEach((listener) => listener());
    }

    private accounts() {
        return this.state.windows.slots.filter((slot) => slot.online).map((slot) => slot.account);
    }

    private connections(): AccountConnections[] {
        return this.state.windows.slots
            .filter((slot) => slot.online)
            .map(({ account, config }) => {
                const adapter =
                    (kind: AdapterStatus['kind'], detail: string) =>
                    (network: { name: string; enabled?: boolean }) =>
                        ({
                            name: network.name,
                            kind,
                            status: network.enabled === false ? 'disabled' : 'ok',
                            detail:
                                network.enabled === false
                                    ? this.text('已停用', 'Disabled')
                                    : detail,
                        }) satisfies AdapterStatus;
                return {
                    ...account,
                    adapters: [
                        ...config.networks.httpServers.map(
                            adapter(
                                'httpServer',
                                this.text('HTTP 服务已启动', 'HTTP server listening'),
                            ),
                        ),
                        ...config.networks.httpClients.map(
                            adapter(
                                'httpClient',
                                this.text('HTTP 上报已启用', 'HTTP reporting enabled'),
                            ),
                        ),
                        ...config.networks.wsServers.map(
                            adapter(
                                'wsServer',
                                this.text('WebSocket 服务已启动', 'WebSocket server listening'),
                            ),
                        ),
                        ...config.networks.wsClients.map(
                            adapter(
                                'wsClient',
                                this.text('WebSocket 已连接', 'WebSocket connected'),
                            ),
                        ),
                    ],
                };
            });
    }

    private emitState() {
        for (const feed of this.state.feeds) {
            if (feed.path === '/api/state/stream') {
                feed.send({ resource: 'processes', data: this.state.windows.processes });
                feed.send({ resource: 'qq-list', data: this.accounts() });
                feed.send({ resource: 'connections', data: this.connections() });
            }
        }

        const { accounts } = this.state.storage.snapshot;
        const stored = new Map(accounts.map((account) => [account.uin, account]));

        for (const slot of this.state.windows.slots) {
            const account = stored.get(slot.account.uin);

            if (account) {
                account.online = slot.online;
            } else if (slot.online) {
                accounts.push({
                    ...slot.account,
                    online: true,
                    messagesBytes: 0,
                    mediaBytes: 0,
                    reactionsBytes: 0,
                    totalBytes: 0,
                });
            }
        }
    }

    private addLog(message: string, level: LogLevel = 'info', uin = DEMO_UIN) {
        const log = demoLog((this.state.logs.at(-1)?.id ?? 0) + 1, message, level);
        log.uin = Number(uin);
        this.state.logs = [...this.state.logs.slice(-199), log];
        this.state.feeds.forEach((feed) => {
            if (feed.path === '/api/logs/stream') {
                feed.send(log);
            }
        });
    }

    private closeFeeds() {
        [...this.state.feeds].forEach((feed) => feed.close());
    }

    private stream(path: string, signal?: AbortSignal | null, frames?: unknown[]) {
        if (signal?.aborted) {
            throw new DOMException('DEMO request aborted', 'AbortError');
        }

        const encoder = new TextEncoder();
        const feeds = this.state.feeds;
        let dispose: (() => void) | null = null;
        const stream = new ReadableStream<Uint8Array>(
            {
                start: (controller) => {
                    let closed = false;

                    const close = () => {
                        if (closed) {
                            return;
                        }

                        closed = true;
                        signal?.removeEventListener('abort', close);
                        feeds.delete(feed);
                        controller.close();
                    };

                    const feed: Feed = {
                        path,
                        close,
                        send: (data) => {
                            if (closed) {
                                return;
                            }

                            const frame = encoder.encode(`data: ${JSON.stringify(data)}\n\n`);

                            if (frame.byteLength > (controller.desiredSize ?? 0)) {
                                dispose?.();
                                const error = new Error('DEMO: Stream buffer limit reached');
                                controller.error(error);
                                this.announce({
                                    zh: '事件流缓冲区已满。',
                                    en: 'Event stream buffer is full.',
                                });
                                return;
                            }

                            controller.enqueue(frame);
                        },
                    };

                    dispose = () => {
                        closed = true;
                        signal?.removeEventListener('abort', close);
                        feeds.delete(feed);
                    };

                    if (frames) {
                        frames.forEach(feed.send);
                        close();
                        return;
                    }

                    if (feeds.size >= 16) {
                        throw new Error('DEMO: Too many open streams');
                    }

                    feeds.add(feed);
                    signal?.addEventListener('abort', close, { once: true });

                    if (path === '/api/logs/stream') {
                        this.state.logs.forEach(feed.send);
                    } else {
                        feed.send({ kind: 'ready' });
                    }

                    if (path === '/api/state/stream') {
                        this.emitState();
                    }
                },
                cancel: () => {
                    dispose?.();
                },
            },
            { highWaterMark: 256 * 1024, size: (frame) => frame.byteLength },
        );
        return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
    }

    private unhandled(path: string, method: string) {
        this.announce({
            zh: `未知接口：${method} ${path}`,
            en: `Unknown endpoint: ${method} ${path}`,
        });
        return fakeError(`DEMO: Unsupported endpoint ${method} ${path}`, 404);
    }

    private invoke(slot: DemoWindow, action: string, params: Body): DebugInvokeResult {
        const { uin, nickname } = slot.account;
        const { messages } = slot;
        let data: unknown;

        switch (action) {
            case 'get_login_info':
                data = { user_id: Number(uin), nickname };
                break;
            case 'get_friend_list':
                data = [{ user_id: 10002, nickname: 'DEMO friend', remark: 'DEMO contact' }];
                break;
            case 'get_group_list':
                data = [
                    {
                        group_id: 20001,
                        group_name: 'DEMO practice group',
                        member_count: 2,
                        max_member_count: 200,
                    },
                ];
                break;
            case 'get_group_member_list':
                if (Number(params.group_id) !== 20001) {
                    return { status: 'failed', retcode: 1404, message: 'DEMO: Unknown group' };
                }

                data = [
                    {
                        group_id: 20001,
                        user_id: 10002,
                        nickname: 'DEMO friend',
                        card: 'DEMO',
                        role: 'member',
                    },
                ];
                break;
            case 'get_msg':
                data = messages.get(Number(params.message_id));

                if (!data) {
                    return {
                        status: 'failed',
                        retcode: 1404,
                        message: this.text(
                            '找不到这条消息，请检查消息 ID。',
                            'Message not found. Check the message ID.',
                        ),
                    };
                }

                if (Number(params.message_id) === this.state.tutorial.sentMessageId) {
                    this.state.tutorial.inspectedMessageId = Number(params.message_id);
                }

                break;
            case 'send_private_msg':
            case 'send_group_msg':
            case 'send_group_forward_msg':
            case 'send_private_forward_msg': {
                const group = action.includes('group');
                const message = params[action.includes('forward') ? 'messages' : 'message'];

                if (
                    Number(params[group ? 'group_id' : 'user_id']) !== (group ? 20001 : 10002) ||
                    !(
                        (typeof message === 'string' && message.length) ||
                        (Array.isArray(message) && message.length)
                    )
                ) {
                    return {
                        status: 'failed',
                        retcode: 1400,
                        message: this.text(
                            '请填写消息内容。示例好友是 10002，示例群是 20001。',
                            'Enter a message for sample contact 10002 or group 20001.',
                        ),
                    };
                }

                const text =
                    typeof message === 'string'
                        ? message
                        : (message as unknown[])
                              .map((segment) => {
                                  const item = object(segment);
                                  const data = item.type === 'text' ? object(item.data) : {};
                                  return typeof data.text === 'string' ? data.text : '';
                              })
                              .join('');
                const messageId = this.state.nextMessageId++;

                if (uin === DEMO_UIN && action === 'send_private_msg' && text === '#nl') {
                    this.state.tutorial.sentMessageId = messageId;
                }

                messages.set(messageId, {
                    message_id: messageId,
                    user_id: 10002,
                    ...(group ? { group_id: 20001 } : {}),
                    message,
                    time: Math.floor(Date.now() / 1000),
                    sender: { user_id: Number(uin), nickname },
                });

                if (messages.size > 100) {
                    messages.delete(messages.keys().next().value!);
                }

                this.addLog(
                    text === '#nl'
                        ? `DEMO: #nl sample reply recorded (message ${messageId})`
                        : `DEMO: Sample message ${messageId} recorded`,
                    'success',
                    uin,
                );
                this.state.feeds.forEach((feed) => {
                    if (feed.path === '/api/debug/stream') {
                        feed.send({
                            kind: 'event',
                            uin,
                            event: {
                                post_type: 'message',
                                message_type: group ? 'group' : 'private',
                                user_id: 10002,
                                ...(group ? { group_id: 20001 } : {}),
                                message_id: messageId,
                                message,
                                demo: true,
                            },
                        });
                    }
                });
                this.announce({
                    zh: `已记录示例消息 ${messageId}。`,
                    en: `Sample message ${messageId} recorded.`,
                });
                data = { message_id: messageId };
                break;
            }

            default:
                return {
                    status: 'failed',
                    retcode: 1404,
                    message: `DEMO: Choose another action. ${action} is unavailable in the simulator.`,
                };
        }

        return {
            status: 'ok',
            retcode: 0,
            data,
            message: this.text('调用成功。', 'Action complete.'),
        };
    }

    private cleanup(body: Body): Response {
        const request = body as unknown as StorageCleanupRequest;
        const snapshot = this.state.storage.snapshot;
        let freedBytes: number;
        let deletedFiles: number;
        let uins: string[] = [];

        if (request.scope === 'logs') {
            // The real transport closes old writers, clears their files, and reopens empty writers.
            deletedFiles = snapshot.logs.fileCount;
            freedBytes = snapshot.logs.totalBytes;
            snapshot.logs.totalBytes = 0;
            snapshot.logs.fileCount = snapshot.logs.activeFileCount;
        } else if (request.scope === 'temporary') {
            // Temporary fixtures retain the active transfers and their share of sample bytes.
            deletedFiles = snapshot.temporary.fileCount - snapshot.temporary.activeItemCount;
            freedBytes = Math.floor(
                (snapshot.temporary.totalBytes * deletedFiles) /
                    Math.max(1, snapshot.temporary.fileCount),
            );
            snapshot.temporary.totalBytes -= freedBytes;
            snapshot.temporary.fileCount = snapshot.temporary.activeItemCount;
        } else if (request.scope === 'account' || request.scope === 'allAccounts') {
            if (!['messages', 'media', 'reactions'].includes(request.category)) {
                return fakeError('DEMO: Invalid cleanup category');
            }

            const accounts =
                request.scope === 'account'
                    ? snapshot.accounts.filter((item) => item.uin === request.uin)
                    : snapshot.accounts;

            if (!accounts.length) {
                return fakeError('DEMO: Unknown cleanup account', 404);
            }

            if (
                request.scope === 'allAccounts' &&
                request.confirmation !== ALL_ACCOUNTS_CONFIRMATION
            ) {
                return fakeError('DEMO: Explicit all-account confirmation required');
            }

            if (accounts.some((account) => account.online)) {
                return fakeError(
                    this.text('请先断开要清理的账号。', 'Disconnect the selected accounts first.'),
                    409,
                );
            }

            uins = accounts.map((account) => account.uin);
            const field = `${request.category}Bytes` as const;
            freedBytes = 0;
            deletedFiles = 0;

            for (const account of accounts) {
                if (account[field]) {
                    deletedFiles++;
                }

                freedBytes += account[field];
                account.totalBytes -= account[field];
                account[field] = 0;

                if (request.category === 'messages') {
                    this.state.windows.byUin(account.uin)?.messages.clear();
                }
            }
        } else {
            return fakeError('DEMO: Unknown cleanup scope');
        }

        const accountDataBytes = snapshot.accounts.reduce(
            (sum, account) => sum + account.totalBytes,
            0,
        );
        snapshot.totals = {
            logsBytes: snapshot.logs.totalBytes,
            temporaryBytes: snapshot.temporary.totalBytes,
            accountDataBytes,
            managedBytes:
                snapshot.logs.totalBytes + snapshot.temporary.totalBytes + accountDataBytes,
        };
        const lastCleanup = {
            at: new Date().toISOString(),
            scope: request.scope,
            accountScope:
                request.scope === 'account'
                    ? ('single' as const)
                    : request.scope === 'allAccounts'
                      ? ('all' as const)
                      : ('global' as const),
            ...('category' in request ? { category: request.category } : {}),
            ...('uin' in request ? { uin: request.uin } : {}),
            deletedFiles,
            freedBytes,
            failureCount: 0,
            failures: [],
        };
        this.state.storage.lastCleanup = lastCleanup;
        this.addLog(`DEMO: Removed ${deletedFiles} sample files (${freedBytes} bytes)`, 'success');
        this.announce({
            zh: `已清理 ${deletedFiles} 个示例文件。`,
            en: `Removed ${deletedFiles} sample files.`,
        });
        return json({
            success: true,
            message: 'DEMO: Cleanup completed.',
            scope: request.scope,
            cleanup: {
                deletedFiles,
                freedBytes,
                failures: [],
                skippedActiveItems:
                    request.scope === 'temporary' ? snapshot.temporary.activeItemCount : 0,
                status: snapshot.logs,
                ...('category' in request ? { category: request.category, uins } : {}),
            },
            snapshot,
            lastCleanup,
        });
    }
}
