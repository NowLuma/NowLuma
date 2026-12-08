import { getRuntimeIntegrity, HookManager } from '@nowluma/bridge';
import { configureFileTransport } from '@nowluma/common/log-file-transport';
import { closeLogger, createLogger } from '@nowluma/common/logger';
import {
    DEFAULT_LOG_MAX_TOTAL_MB,
    DEFAULT_LOG_PER_UIN,
    DEFAULT_LOG_RETAIN_DAYS,
    loadRuntimeConfig,
} from '@nowluma/common/runtime';
import { OneBotManager } from '@nowluma/onebot/manager';
import { migrateGlobalSettings } from '@nowluma/onebot/global-config';
import { cleanupInvalidPerUinConfigs } from '@nowluma/onebot/config';
import {
    isMessageStoreMigrationWorkerData,
    runMessageStoreMigrationWorker,
} from '@nowluma/onebot/message-store-migration-worker';
import { workerData } from 'node:worker_threads';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { KernelPolicyStore } from './kernel-policy';
import { BridgeManager } from './bridge/manager';
import { createNotificationManager } from './notifications/manager';
import { createStateWiring } from './webui/state-wiring';
import { initWebUI } from './webui/server';
import { bindSystemFaceCatalog } from './sys-face-catalog';
import { logRuntimeIntegrity } from './runtime-integrity-log';
import { createDockerQqInstances } from './docker-qq-instances';
import { RESTART_EXIT_CODE, runApplication } from './update/startup';

const log = createLogger('App');
const updateRoot =
    typeof __PACKAGED__ === 'undefined' ? undefined : path.dirname(fileURLToPath(import.meta.url));

function installProcessGuards(): void {
    // Last-resort process guards. This is a long-running daemon: a hooked QQ pipe
    // can drop at any moment, and a stray rejection on a detached callback (or a
    // throw that escapes one) must NOT take the whole process down — otherwise
    // Docker restarts it (dropping every session) and a bare Windows run just dies
    // ("connection pipe closed", bot offline). Log and keep serving; the bridge's
    // own watcher reconnects the dropped pipe. Targeted handlers still cover the
    // known paths (e.g. the hook-client send deferreds) — these only catch what
    // slips through, and surface its stack so the real source can be fixed.
    process.on('unhandledRejection', (reason) => {
        log.error(
            'unhandledRejection (kept alive): %s',
            reason instanceof Error ? (reason.stack ?? reason.message) : String(reason),
        );
    });
    process.on('uncaughtException', (error) => {
        log.error('uncaughtException (kept alive): %s', error.stack ?? error.message);
    });
}

async function main() {
    const runtimeConfig = loadRuntimeConfig();
    await configureFileTransport({
        maxTotalMb: runtimeConfig.logMaxTotalMb ?? DEFAULT_LOG_MAX_TOTAL_MB,
        retainDays: runtimeConfig.logRetainDays ?? DEFAULT_LOG_RETAIN_DAYS,
        perUinEnabled: runtimeConfig.logPerUin ?? DEFAULT_LOG_PER_UIN,
    });
    log.info('Nowluma starting');
    logRuntimeIntegrity(await getRuntimeIntegrity());

    const qqInstances =
        process.platform === 'linux' && process.env.NOWLUMA_DOCKER_QQ_LAUNCH === '1'
            ? createDockerQqInstances(homedir())
            : undefined;
    await qqInstances?.restore();

    // One-shot: lift a legacy per-UIN musicSignUrl into the global store before
    // any session (and thus any per-UIN config rewrite) can drop it.
    migrateGlobalSettings();

    // One-shot: purge any persisted phantom accounts (onebot_<garbage>.json) the
    // native hook may have created with a timestamp-shaped UIN (issue #162).
    cleanupInvalidPerUinConfigs();

    const bridgeManager = new BridgeManager();
    bindSystemFaceCatalog(bridgeManager);
    const oneBotManager = new OneBotManager();
    oneBotManager.bind(bridgeManager);
    const autoLoadOnDiscovery = runtimeConfig.hookAutoLoad === true;

    // WebUI state-push wiring: HookManager + BridgeManager edges publish
    // `processes` / `qq-list` / `connections` invalidations into a bus the
    // /api/state/stream SSE handler subscribes to (no REST polling required).
    const stateWiring = createStateWiring(bridgeManager);
    const kernelPolicy = new KernelPolicyStore();
    const hookManager = new HookManager({
        authorizeAccount: async (uin) => kernelPolicy.authorize(uin),
        bridgeManager,
        autoLoadOnDiscovery,
        onSessionsChanged: stateWiring.onSessionsChanged,
    });

    if (autoLoadOnDiscovery) {
        log.info(
            'hook auto-load enabled: discovered QQ accounts require explicit kernel selection',
        );
    }

    // Global notification subsystem (account up/down → webhook). Bound AFTER
    // OneBotManager so the nickname fallback is already populated when it observes.
    // Lifecycle events identify their PID; an older process with the same UIN
    // must not supply facts for a recovered account.
    const notificationManager = createNotificationManager(async (uin, pid) => {
        const found = (await hookManager.listProcesses()).find(
            (p) => p.pid === pid && p.uin === uin,
        );
        return found ? { status: found.status, pid: found.pid, error: found.error } : undefined;
    });
    notificationManager.bind(bridgeManager);

    let stopWebUI: (() => Promise<void>) | undefined;

    if (
        (typeof __BUILD_WEBUI__ !== 'undefined' && __BUILD_WEBUI__) ||
        process.env.NOWLUMA_DEV_WEBUI === '1'
    ) {
        try {
            const started = await initWebUI(
                runtimeConfig.webuiPort || 5099,
                oneBotManager,
                hookManager,
                notificationManager,
                {
                    host: runtimeConfig.webuiHost,
                    tlsEnabled: runtimeConfig.webuiTls?.enabled,
                    trustProxy: runtimeConfig.trustProxy,
                    stateBus: stateWiring.bus,
                    updateRoot,
                    kernelPolicy,
                    launchQq: qqInstances?.launch,
                    restart: () => {
                        void shutdown('update', RESTART_EXIT_CODE);
                    },
                },
            );
            stopWebUI = started.stop;
        } catch (err) {
            log.error('Failed to start WebUI: ', err);
        }
    }

    // Graceful shutdown: dispose managers, await log flush, then exit.
    // SIGINT (Ctrl-C) and SIGTERM (Docker/systemd) take the same path.
    let shutdownStarted = false;

    const shutdown = async (signal: string, requestedExitCode = 0) => {
        if (shutdownStarted) {
            return;
        }

        shutdownStarted = true;
        log.warn(`Shutting down (${signal})...`);
        let exitCode = requestedExitCode;

        try {
            await oneBotManager.dispose();
        } catch (error) {
            exitCode = 1;
            log.error(
                'OneBot shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        try {
            notificationManager.dispose();
        } catch (error) {
            exitCode = 1;
            log.error(
                'notification shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        try {
            if (stopWebUI) {
                await stopWebUI();
            }
        } catch (error) {
            exitCode = 1;
            log.error(
                'WebUI shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        // Observers go deaf before Hook teardown. Hook dispose then emits the
        // same disconnected → PID detach → Bridge closed path as a live drop;
        // those closed edges must not look like a runtime offline.
        try {
            stateWiring.dispose();
        } catch (error) {
            exitCode = 1;
            log.error(
                'state wiring shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        try {
            hookManager.dispose();
        } catch (error) {
            exitCode = 1;
            log.error(
                'hook shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        try {
            await bridgeManager.dispose();
        } catch (error) {
            exitCode = 1;
            log.error(
                'bridge shutdown failed: %s',
                error instanceof Error ? (error.stack ?? error.message) : String(error),
            );
        }

        if (qqInstances) {
            await qqInstances.stop();
        }

        await closeLogger();
        process.exit(exitCode);
    };

    process.on('SIGINT', () => {
        void shutdown('SIGINT');
    });
    process.on('SIGTERM', () => {
        void shutdown('SIGTERM');
    });

    if (process.send) {
        process.on('message', (message) => {
            if (message === 'shutdown') {
                void shutdown('launcher');
            }
        });
        process.on('disconnect', () => {
            void shutdown('launcher disconnected');
        });
        process.send('ready');
    }
}

if (isMessageStoreMigrationWorkerData(workerData)) {
    runMessageStoreMigrationWorker(workerData).catch(() => {
        process.exitCode = 1;
    });
} else if (updateRoot && !process.env.NOWLUMA_UPDATE_ROOT) {
    void runApplication(updateRoot);
} else {
    installProcessGuards();
    main().catch(async (error) => {
        log.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
        await closeLogger();
        process.exit(1);
    });
}
