import type { DemoApi, TutorialBaseline } from './api';
import type { TutorialId, TutorialLanguage } from './tutorial-options';

export type TutorialText = Readonly<{ zh: string; en: string }>;
export type TutorialTarget = Readonly<{ selector: string }>;
export type TutorialProof =
    | 'reading'
    | 'login'
    | 'consent'
    | 'password'
    | 'appearance'
    | 'console'
    | 'process'
    | 'kernel'
    | 'second-window'
    | 'second-scan'
    | 'second-selected'
    | 'second-connected'
    | 'online'
    | 'stopped'
    | 'account-config'
    | 'http-config'
    | 'config-saved'
    | 'logs'
    | 'log-filter'
    | 'trace-export'
    | 'debug'
    | 'message-sent'
    | 'message-inspected'
    | 'appearance-panel'
    | 'service-panel'
    | 'service-saved'
    | 'storage-panel'
    | 'storage-saved'
    | 'logs-cleaned'
    | 'backup-export'
    | 'docker-update'
    | 'diagnostics'
    | 'offline';
export type TutorialStep = Readonly<{
    id: string;
    title: TutorialText;
    hint: TutorialText;
    route: string;
    proof: TutorialProof;
    target: TutorialTarget;
}>;
export type TutorialLesson = Readonly<{
    id: TutorialId;
    title: TutorialText;
    baseline: TutorialBaseline;
    steps: readonly TutorialStep[];
}>;

// Selectors identify the same real controls in both console languages.
export const tutorialControl = (id: string, container = '.demo-console') =>
    `${container} [data-tutorial-control="${id}"]`;
const processTarget = { selector: tutorialControl('process-detail') };
const consoleTarget = { selector: '.demo-console main' };
const serviceTarget = { selector: tutorialControl('service-port') };
const diagnosticsTarget = { selector: tutorialControl('diagnostics-home') };
const actionTarget = { selector: `${tutorialControl('debug-action')} button` };

const overview: TutorialStep = {
    id: 'overview',
    title: { zh: '看当前账号和连接', en: 'Find your account and connections' },
    hint: {
        zh: '在「连接概览」找到 QQ 10001，再看下方的机器人连接状态。',
        en: 'Find QQ 10001 in Connection overview, then check the bot status below.',
    },
    route: '/',
    proof: 'console',
    target: consoleTarget,
};
const process: TutorialStep = {
    id: 'process',
    title: { zh: '找到 QQ 10001', en: 'Find QQ 10001' },
    hint: {
        zh: '在「进程」里找到 PID 4242，点开查看账号和接入状态。',
        en: 'Choose PID 4242 in Processes to see its account and connection status.',
    },
    route: '/processes',
    proof: 'process',
    target: processTarget,
};
const config: TutorialStep = {
    id: 'account',
    title: { zh: '查看账号的消息设置', en: 'Check message settings' },
    hint: {
        zh: '选中 QQ 10001，打开「消息行为」，找到状态回复开关。',
        en: 'Select DEMO 小光 / 10001 and open Message behavior.',
    },
    route: '/config',
    proof: 'account-config',
    target: { selector: '#config-panel-general' },
};
const http: TutorialStep = {
    id: 'http',
    title: { zh: '打开 HTTP 接口配置', en: 'Open the HTTP adapter configuration' },
    hint: {
        zh: '点「HTTP 接口」，查看 DEMO HTTP 的监听地址和开关。',
        en: 'Under HTTP API, find DEMO HTTP’s listen address and switch.',
    },
    route: '/config',
    proof: 'http-config',
    target: { selector: '#config-tab-httpServers' },
};
const saveConfig: TutorialStep = {
    id: 'save-config',
    title: { zh: '保存 HTTP 设置', en: 'Save the sample account configuration' },
    hint: {
        zh: '在 DEMO HTTP 旁点「编辑」，改好名称并保存。也可以点「立即保存」。',
        en: 'Edit the name of DEMO HTTP and save it, or choose Save now.',
    },
    route: '/config',
    proof: 'config-saved',
    target: { selector: tutorialControl('config-save') },
};
const logs: TutorialStep = {
    id: 'logs',
    title: { zh: '找到运行记录', en: 'Find a log entry' },
    hint: {
        zh: '找到一条带 DEMO 标记的日志，看看它的时间和级别。',
        en: 'Find entries marked DEMO. You’ll filter them in the next step.',
    },
    route: '/logs',
    proof: 'logs',
    target: { selector: tutorialControl('log-workspace') },
};
const filterLogs: TutorialStep = {
    id: 'filter',
    title: { zh: '搜索 DEMO 日志', en: 'Filter logs for DEMO' },
    hint: {
        zh: '在搜索框输入 DEMO，列表会留下匹配的日志。',
        en: 'Type DEMO in the search box to filter the list.',
    },
    route: '/logs',
    proof: 'log-filter',
    target: { selector: tutorialControl('log-search') },
};
const service: TutorialStep = {
    id: 'service',
    title: { zh: '打开服务设置', en: 'Inspect service settings' },
    hint: {
        zh: '在「服务」查看控制台的端口 5099、绑定地址和代理设置。',
        en: 'In Service, check console port 5099, the bind address, and proxy settings.',
    },
    route: '/settings?tab=system',
    proof: 'service-panel',
    target: serviceTarget,
};
const diagnostics: TutorialStep = {
    id: 'diagnostics',
    title: { zh: '找到 QQ 数据目录', en: 'Inspect deployment directories' },
    hint: {
        zh: '在「运行目录」里找到 QQ 数据路径，查看它是否可写。',
        en: 'In Runtime directories, check the working directory, HOME, and which folders are writable.',
    },
    route: '/settings?tab=system',
    proof: 'diagnostics',
    target: diagnosticsTarget,
};
const storage: TutorialStep = {
    id: 'storage',
    title: { zh: '查看存储空间', en: 'Check storage usage' },
    hint: {
        zh: '在「空间用量」里看看日志、账号数据库和临时文件各占多少空间。',
        en: 'Compare the space used by logs, account databases and temporary files.',
    },
    route: '/settings?tab=storage',
    proof: 'storage-panel',
    target: { selector: tutorialControl('storage-usage') },
};

function reading(id: string, title: TutorialText, hint: TutorialText, route = '/'): TutorialStep {
    return { id, title, hint, route, proof: 'reading', target: consoleTarget };
}

const firstRun: readonly TutorialStep[] = [
    {
        id: 'login',
        title: { zh: '用示例密码登录', en: 'Sign in with the sample password' },
        hint: {
            zh: '访问密码填 DemoOnly!2026，再点「打开工作台」。',
            en: 'Enter DemoOnly!2026, then choose Open workspace.',
        },
        route: '/',
        proof: 'login',
        target: { selector: '#login-password' },
    },
    {
        id: 'consent',
        title: {
            zh: '阅读使用说明和隐私说明',
            en: 'Read and acknowledge the notices',
        },
        hint: {
            zh: '阅读使用和隐私说明，勾选「我已阅读」，然后点「确认并继续」。',
            en: 'Read the usage and privacy notices, select I have read, then choose Confirm and continue.',
        },
        route: '/',
        proof: 'consent',
        target: { selector: tutorialControl('agreement-ack') },
    },
    {
        id: 'password',
        title: { zh: '更改访问密码', en: 'Set the sample password' },
        hint: {
            zh: '两个密码框都填 DemoChanged!2026，然后点「保存并继续」。',
            en: 'Enter DemoChanged!2026 in both fields and choose Save and continue.',
        },
        route: '/',
        proof: 'password',
        target: { selector: '#onboarding-cpw-new' },
    },
    {
        id: 'effects',
        title: { zh: '选择显示效果', en: 'Choose display effects' },
        hint: {
            zh: '选好动效和玻璃材质，点「保存并进入工作台」。',
            en: 'Choose motion and glass material, then select Save and open dashboard.',
        },
        route: '/',
        proof: 'appearance',
        target: { selector: '.demo-console [role="radiogroup"]' },
    },
    {
        id: 'finish',
        title: { zh: '进入工作台', en: 'Open the dashboard' },
        hint: {
            zh: '工作台会显示当前 QQ 会话和下一步操作。',
            en: 'The dashboard shows your QQ session and next action.',
        },
        route: '/',
        proof: 'console',
        target: consoleTarget,
    },
];
const qq: readonly TutorialStep[] = [
    process,
    {
        id: 'kernel',
        title: {
            zh: '确认接入账号',
            en: 'Confirm account connection',
        },
        hint: {
            zh: '在 PID 4242 详情点「加载」。核对账号，勾选风险确认，再点「确认并接入」。',
            en: 'Choose Load for PID 4242. Check the account, acknowledge the risks, then choose Confirm and connect.',
        },
        route: '/processes',
        proof: 'kernel',
        target: { selector: tutorialControl('process-load') },
    },
    {
        id: 'online',
        title: { zh: '确认 QQ 在线', en: 'Check the sample session' },
        hint: {
            zh: '在进程详情里确认 QQ 10001 的状态已变成「已在线」。',
            en: 'Wait for PID 4242 to show Online in the process details.',
        },
        route: '/processes',
        proof: 'online',
        target: processTarget,
    },
    {
        id: 'stop',
        title: { zh: '卸载会话', en: 'Unload the session' },
        hint: {
            zh: '点「卸载」，在弹窗里再点一次「卸载」。重新接入时点「加载」。',
            en: 'Choose Unload and confirm in the dialog. Choose Load to reconnect later.',
        },
        route: '/processes',
        proof: 'stopped',
        target: { selector: tutorialControl('process-unload') },
    },
];

function lesson(
    id: TutorialId,
    title: TutorialText,
    steps: readonly TutorialStep[],
    baseline: TutorialBaseline = 'ready',
): TutorialLesson {
    return { id, title, steps, baseline };
}

export const TUTORIAL_LESSONS: Record<TutorialId, TutorialLesson> = {
    index: lesson('index', { zh: '开始使用', en: 'Documentation start' }, [
        reading(
            'boundary',
            { zh: '先认识工作台', en: 'Start with the chapter console' },
            {
                zh: '先在工作台查看示例会话，再到「QQ 会话」查看进程详情。',
                en: 'Start with the sample session on the dashboard, then open its process details in QQ sessions.',
            },
        ),
        overview,
        process,
    ]),
    introduction: lesson('introduction', { zh: '认识控制台', en: 'Explore the console' }, [
        overview,
        config,
        reading(
            'layers',
            { zh: '查看连接地址', en: 'Check session and endpoint status' },
            {
                zh: '点「HTTP 接口」，查看 DEMO HTTP 的地址和启用状态。',
                en: 'Open HTTP API to check the address and status of DEMO HTTP.',
            },
            '/config',
        ),
    ]),
    'install-docker': lesson(
        'install-docker',
        { zh: '安装 Docker 版之后', en: 'Post-Docker-install console checks' },
        [
            reading(
                'post-install',
                { zh: '打开 Docker 控制台', en: 'Explore your Docker console' },
                {
                    zh: '这里是安装后的工作台。点「下一步」，一起找到控制台端口和 QQ 桌面。',
                    en: 'This is the dashboard after installation. Choose Next to find the console port and QQ desktop.',
                },
            ),
            service,
            diagnostics,
            process,
        ],
    ),
    'install-native': lesson(
        'install-native',
        { zh: '桌面版安装之后', en: 'Post-native-install console checks' },
        [
            reading(
                'post-install',
                { zh: '打开本机控制台', en: 'Explore a native installation' },
                {
                    zh: '从工作台出发，找到服务端口、数据目录和正在运行的 QQ。',
                    en: 'Start on the dashboard, then find the service port, data directory and running QQ process.',
                },
            ),
            service,
            diagnostics,
            process,
        ],
    ),
    'first-run': lesson(
        'first-run',
        { zh: '首次登录与设置', en: 'First login and setup' },
        firstRun,
        'clean',
    ),
    overview: lesson('overview', { zh: '认识工作台', en: 'Explore the dashboard' }, [
        overview,
        process,
        config,
    ]),
    'qq-connection': lesson(
        'qq-connection',
        { zh: '接入和断开 QQ', en: 'Connect and disconnect QQ' },
        qq,
        'detected',
    ),
    'multi-qq': lesson('multi-qq', { zh: '添加第二个 QQ', en: 'Add a second QQ account' }, [
        {
            id: 'launch',
            title: { zh: '再开一个 QQ 窗口', en: 'Open a second window' },
            hint: {
                zh: '第一个账号已经在线。点「新开 QQ」，列表里会出现 QQ 2。',
                en: 'Your first account is online. Choose Open another QQ to add QQ 2.',
            },
            route: '/processes',
            proof: 'second-window',
            target: { selector: tutorialControl('qq-launch') },
        },
        {
            id: 'scan',
            title: { zh: '登录第二个账号', en: 'Sign in to the second account' },
            hint: {
                zh: '在 QQ 2 右侧点「打开窗口」，再点「模拟扫码」。',
                en: 'Choose Open window next to QQ 2, then Simulate scan.',
            },
            route: '/processes',
            proof: 'second-scan',
            target: { selector: '.demo-console [data-qq-window="2"]' },
        },
        {
            id: 'select',
            title: { zh: '选中 QQ 10003', en: 'Select QQ 10003' },
            hint: {
                zh: '在下方的进程列表点 QQ 10003，打开它的详情。',
                en: 'Choose QQ 10003 in the process list below to see its details.',
            },
            route: '/processes',
            proof: 'second-selected',
            target: { selector: 'button[data-process-pid]' },
        },
        {
            id: 'connect',
            title: { zh: '接入 QQ 10003', en: 'Connect QQ 10003' },
            hint: {
                zh: '点「加载」，核对 QQ 号，勾选风险确认，再点「确认并接入」。',
                en: 'Choose Load, check the account number, acknowledge the risks and select Confirm and connect.',
            },
            route: '/processes',
            proof: 'second-connected',
            target: { selector: tutorialControl('process-load') },
        },
        reading(
            'manage',
            { zh: '分别管理两个账号', en: 'Manage the accounts separately' },
            {
                zh: '在「机器人连接」切换账号，为每个账号设置各自的连接和端口。',
                en: 'Switch accounts in Bot connections to set up separate connections and ports.',
            },
            '/config',
        ),
    ]),
    'onebot-config': lesson('onebot-config', { zh: '连接机器人', en: 'Connect a bot' }, [
        config,
        http,
        saveConfig,
        reading(
            'availability',
            { zh: '保存后验证连接', en: 'Verify the connection after saving' },
            {
                zh: '保存后查看端点状态；连接失败时，检查监听地址、令牌、防火墙和客户端日志。',
                en: 'Check the endpoint status after saving. If the connection fails, check the listen address, token, firewall, and client logs.',
            },
            '/config',
        ),
    ]),
    logs: lesson('logs', { zh: '日志搜索与导出', en: 'Log filtering and export' }, [
        logs,
        filterLogs,
        {
            id: 'trace-export',
            title: { zh: '导出完整示例 TRACE', en: 'Export the full sample TRACE' },
            hint: {
                zh: '在日志工具栏点「导出完整 TRACE」，然后打开导出的文件。',
                en: 'Choose Export full TRACE in the log toolbar, then open the exported file.',
            },
            route: '/logs',
            proof: 'trace-export',
            target: { selector: tutorialControl('log-export-trace') },
        },
    ]),
    debug: lesson('debug', { zh: '示例发送与查询', en: 'Sample send and lookup' }, [
        {
            id: 'debug',
            title: { zh: '打开接口调用', en: 'Open the action tester' },
            hint: {
                zh: '在「接口调用」中选中 QQ 10001，找到接口选择框。',
                en: 'In the action tester, choose QQ 10001 and find the action selector.',
            },
            route: '/debug',
            proof: 'debug',
            target: actionTarget,
        },
        {
            id: 'send',
            title: { zh: '发送一条示例消息', en: 'Send a sample message' },
            hint: {
                zh: '选 send_private_msg，user_id 填 10002，消息填 #nl，点「运行调用」。',
                en: 'Select send_private_msg. Enter 10002 for user_id and #nl for message, then choose Run action.',
            },
            route: '/debug',
            proof: 'message-sent',
            target: { selector: tutorialControl('debug-run') },
        },
        {
            id: 'get',
            title: { zh: '用消息 ID 查回刚才的消息', en: 'Look up the returned message_id' },
            hint: {
                zh: '复制上一步返回的 message_id，选择 get_msg，填入该 ID 后点「运行调用」。',
                en: 'Copy the message_id from the previous result. Choose get_msg, enter the ID, and select Run action.',
            },
            route: '/debug',
            proof: 'message-inspected',
            target: actionTarget,
        },
    ]),
    'settings-console': lesson(
        'settings-console',
        { zh: '控制台显示设置', en: 'Console appearance settings' },
        [
            {
                id: 'appearance',
                title: { zh: '打开外观设置', en: 'Open appearance settings' },
                hint: {
                    zh: '在「主题」里找到当前配色方案和显示模式。',
                    en: 'Under Theme, find the selected color palette and display mode.',
                },
                route: '/settings?tab=appearance',
                proof: 'appearance-panel',
                target: { selector: tutorialControl('appearance-palette') },
            },
            {
                id: 'save-appearance',
                title: { zh: '切换动效或玻璃效果', en: 'Change and save a display choice' },
                hint: {
                    zh: '切换动效或选择另一种玻璃材质，等待界面提示已保存。',
                    en: 'Toggle motion or select a different glass material. Wait for the saved confirmation.',
                },
                route: '/settings?tab=appearance',
                proof: 'appearance',
                target: { selector: tutorialControl('motion-setting') },
            },
        ],
    ),
    'settings-runtime': lesson(
        'settings-runtime',
        { zh: '保存服务设置', en: 'Save service settings' },
        [
            service,
            {
                id: 'save-service',
                title: { zh: '把控制台端口改为 5100', en: 'Save sample port 5100' },
                hint: {
                    zh: '把端口改为 5100，点「保存服务设置」，查看「重启后生效」提示。',
                    en: 'Change the port to 5100, choose Save service settings, and look for the restart notice.',
                },
                route: '/settings?tab=system',
                proof: 'service-saved',
                target: { selector: tutorialControl('service-port') },
            },
            diagnostics,
        ],
    ),
    'access-network': lesson(
        'access-network',
        { zh: '控制台网络访问', en: 'Console network access' },
        [
            service,
            reading(
                'proxy',
                { zh: '设置监听地址和代理', en: 'Set the bind address and proxy' },
                {
                    zh: '本机访问使用 127.0.0.1。对外访问时配置 HTTPS、强密码和可信代理。',
                    en: 'Use 127.0.0.1 for local access. Configure HTTPS, a strong password, and a trusted proxy for public access.',
                },
                '/settings?tab=system',
            ),
            http,
            saveConfig,
        ],
    ),
    'data-backup': lesson(
        'data-backup',
        { zh: '数据、备份与更新', en: 'Data, backup and updates' },
        [
            storage,
            {
                id: 'retention',
                title: { zh: '保留最近 14 天的日志', en: 'Save 14-day log retention' },
                hint: {
                    zh: '将「保留天数」改为 14，点「保存并应用」，等待保存结果。',
                    en: 'Set retention days to 14, choose Save and apply, and wait for the result.',
                },
                route: '/settings?tab=storage',
                proof: 'storage-saved',
                target: { selector: tutorialControl('storage-retention') },
            },
            {
                id: 'cleanup',
                title: { zh: '清理示例日志', en: 'Confirm sample log cleanup' },
                hint: {
                    zh: '找到「日志」一行，点「清理」，再点「确认清理」。日志占用会变为 0。',
                    en: 'Choose Clear logs, then Confirm cleanup. Log usage will drop to zero.',
                },
                route: '/settings?tab=storage',
                proof: 'logs-cleaned',
                target: { selector: tutorialControl('storage-clean-logs') },
            },
            {
                id: 'backup',
                title: { zh: '导出 DEMO 配置备份', en: 'Export a DEMO configuration backup' },
                hint: {
                    zh: '在「服务配置备份」里保留默认选项，点「导出备份」。',
                    en: 'Under Service configuration backup, keep the default options and choose Export backup.',
                },
                route: '/settings?tab=system',
                proof: 'backup-export',
                target: { selector: tutorialControl('service-backup') },
            },
            {
                id: 'update',
                title: { zh: '找到更新命令', en: 'Find the update command' },
                hint: {
                    zh: '在「关于」选择安装方式。脚本安装用 nowluma update 一起升级管理脚本和镜像。',
                    en: 'In About, choose your installation method. For a scripted install, nowluma update upgrades the script and image together.',
                },
                route: '/settings?tab=about',
                proof: 'docker-update',
                target: { selector: tutorialControl('docker-update-command') },
            },
        ],
    ),
    troubleshooting: lesson(
        'troubleshooting',
        { zh: '排查连接问题', en: 'Troubleshoot a connection' },
        [
            {
                ...process,
                id: 'offline',
                title: {
                    zh: '查看离线会话的错误',
                    en: 'Check the offline session error',
                },
                hint: {
                    zh: '选择离线进程，查看会话状态和错误，再到「运行记录」查找对应条目。',
                    en: 'Select the offline process, read its status and error, then find the matching entry in Run log.',
                },
                proof: 'offline',
            },
            logs,
            filterLogs,
            diagnostics,
        ],
        'offline',
    ),
    demo: lesson('demo', { zh: '控制台操作', en: 'Console walkthrough' }, [
        reading(
            'limits',
            { zh: '跟着提示操作', en: 'Use guidance, control focus and restart' },
            {
                zh: '点「下一步」开始。找不到按钮时，点「定位」跳到操作位置。',
                en: 'Choose Next to start. Use Locate to jump to the highlighted control.',
            },
        ),
        overview,
        config,
        http,
        saveConfig,
    ]),
    planned: lesson('planned', { zh: '路线图', en: 'Roadmap' }, [
        process,
        reading(
            'unavailable',
            { zh: '重写内核', en: 'Rewrite kernel' },
            {
                zh: '当前版本使用兼容内核。首次接入时会显示账号和风险说明。',
                en: 'Current builds use the compatibility kernel. You’ll see the account and notice on first connection.',
            },
            '/processes',
        ),
        diagnostics,
    ]),
    developing: lesson('developing', { zh: '开发检查', en: 'Development checks' }, [
        diagnostics,
        reading(
            'evidence',
            { zh: '检查配置保存结果', en: 'Check the configuration save result' },
            {
                zh: '点「下一步」打开「机器人连接」，查看一个账号的连接设置。',
                en: 'Choose Next to open Bot connections and inspect the account settings.',
            },
            '/settings?tab=system',
        ),
        config,
        saveConfig,
    ]),
};

export type TutorialSnapshot = DemoApi['tutorialSnapshot'];
export type TutorialSurface = Readonly<{
    console: boolean;
    process: boolean;
    selectedPid?: number;
    accountConfig: boolean;
    httpConfig: boolean;
    logs: boolean;
    logFiltered: boolean;
    debug: boolean;
    appearance: boolean;
    service: boolean;
    storage: boolean;
    dockerUpdate: boolean;
    diagnostics: boolean;
}>;

// Pure proof gate: rendered outcomes or accepted domain state, never click delivery.
export function tutorialStepComplete(
    proof: TutorialProof,
    state: TutorialSnapshot,
    surface: TutorialSurface,
): boolean {
    switch (proof) {
        case 'reading':
            return false;
        case 'login':
            return state.authenticated;
        case 'consent':
            return state.consent;
        case 'password':
            return !state.mustChange;
        case 'appearance':
            return state.appearanceSaved;
        case 'console':
            return surface.console;
        case 'process':
            return surface.process;
        case 'second-window':
            return state.secondPid !== undefined;
        case 'second-scan':
            return state.secondScanned;
        case 'second-selected':
            return state.secondScanned && state.secondPid === surface.selectedPid;
        case 'second-connected':
            return state.secondOnline && state.online;
        case 'kernel':
            return state.kernelAccepted;
        case 'online':
            return state.online && surface.process;
        case 'stopped':
            return state.stopped && !state.online;
        case 'account-config':
            return surface.accountConfig;
        case 'http-config':
            return surface.httpConfig;
        case 'config-saved':
            return state.configSaved;
        case 'logs':
            return surface.logs;
        case 'log-filter':
            return surface.logFiltered;
        case 'trace-export':
            return state.traceExported;
        case 'debug':
            return surface.debug;
        case 'message-sent':
            return state.sentMessageId !== null;
        case 'message-inspected':
            return state.sentMessageId !== null && state.inspectedMessageId === state.sentMessageId;
        case 'appearance-panel':
            return surface.appearance;
        case 'service-panel':
            return surface.service;
        case 'service-saved':
            return state.serviceSaved && state.webuiPort === 5100;
        case 'storage-panel':
            return surface.storage;
        case 'storage-saved':
            return state.storageSaved && state.logRetainDays === 14;
        case 'logs-cleaned':
            return state.cleanupScope === 'logs' && state.logsBytes === 0;
        case 'backup-export':
            return state.backupExported;
        case 'docker-update':
            return surface.dockerUpdate;
        case 'diagnostics':
            return surface.diagnostics;
        case 'offline':
            return !state.online && surface.process;
    }
}

export function tutorialText(text: TutorialText, language: TutorialLanguage): string {
    return text[language];
}
