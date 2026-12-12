import { validQqLabel } from '@nowluma/common/qq-windows';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface ProfileSettings {
    label: string;
    autoStart: boolean;
}

// A missing file identifies a pre-manager HOME. Never rewrite unreadable settings.
export function readProfile(home: string): ProfileSettings {
    let text: string;

    try {
        text = readFileSync(path.join(home, '.nowluma-qq.json'), 'utf8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return { label: '', autoStart: true };
        }

        throw error;
    }

    const settings = JSON.parse(text);

    if (!validQqLabel(settings?.label) || typeof settings.autoStart !== 'boolean') {
        throw new Error(`Invalid QQ profile settings in ${home}`);
    }

    return settings;
}

export function saveProfile(home: string, settings: ProfileSettings): void {
    const file = path.join(home, '.nowluma-qq.json');
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(settings), { mode: 0o600 });
    renameSync(temp, file);
}

export function profileDirectory(primaryHome: string) {
    const root = path.join(primaryHome, 'qq-instances');
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const ids: number[] = [];

    for (const entry of readdirSync(root, { withFileTypes: true })) {
        const id = Number(entry.name);

        if (
            entry.isDirectory() &&
            Number.isSafeInteger(id) &&
            id >= 2 &&
            String(id) === entry.name
        ) {
            ids.push(id);
        }
    }

    ids.sort((a, b) => a - b);
    const homes = new Map<number, string>([[1, primaryHome]]);

    for (const id of ids) {
        homes.set(id, path.join(root, String(id)));
    }

    let nextId = (ids.at(-1) ?? 1) + 1;
    return {
        homes,
        allocate() {
            // Reserve a new directory exclusively. Closed windows still own their HOME.
            for (;;) {
                const id = nextId++;

                if (!Number.isSafeInteger(id)) {
                    throw new Error('QQ profile identifier exhausted');
                }

                const home = path.join(root, String(id));

                try {
                    mkdirSync(home, { mode: 0o700 });
                    return { id, home };
                } catch (error) {
                    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
                        throw error;
                    }
                }
            }
        },
    };
}

export function prepareQqEnvironment(home: string): NodeJS.ProcessEnv {
    const config = path.join(home, '.config');
    const qq = path.join(config, 'QQ');
    mkdirSync(qq, { recursive: true, mode: 0o700 });

    // The supervisor exclusively owns this HOME and awaits the previous child's exit.
    for (const name of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
        rmSync(path.join(qq, name), { force: true });
    }

    const env: NodeJS.ProcessEnv = {
        ...process.env,
        HOME: home,
        XDG_CONFIG_HOME: config,
        XDG_DATA_HOME: path.join(home, '.local', 'share'),
        XDG_CACHE_HOME: path.join(home, '.cache'),
        XDG_STATE_HOME: path.join(home, '.local', 'state'),
    };
    delete env.NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD;
    return env;
}
