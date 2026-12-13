import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { APP_VERSION } from '@nowluma/common/version';

const installationFile = 'config/telemetry-id';
const uuidPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;

export const telemetryDeployment =
    existsSync('/.dockerenv') || Boolean(process.env.container) ? 'docker' : 'native';

export function installationId(): string {
    try {
        const id = readFileSync(installationFile, 'utf8').trim();
        if (uuidPattern.test(id)) return id;
        throw new Error('Invalid analytics installation ID');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    mkdirSync('config', { recursive: true });
    const id = randomUUID();
    try {
        writeFileSync(installationFile, id, { flag: 'wx', mode: 0o600 });
        return id;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        const saved = readFileSync(installationFile, 'utf8').trim();
        if (uuidPattern.test(saved)) return saved;
        throw new Error('Invalid analytics installation ID');
    }
}

export function telemetryProperties(environment: string) {
    return {
        app_version: APP_VERSION,
        $app_version: APP_VERSION,
        environment,
        platform: process.platform,
        architecture: process.arch,
        node_version: process.versions.node,
        deployment: telemetryDeployment,
    };
}
