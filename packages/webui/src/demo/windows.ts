import type { QqWindow } from '@nowluma/common/qq-windows';
import type { HookProcessInfo, OneBotConfig } from '@/types';
import { DEMO_PID, DEMO_UIN, demoConfig, demoProcess } from './fixtures';

// Window IDs survive restarts. A PID identifies only one run of a window.
export class DemoWindow {
    readonly id: number;
    readonly account: { uin: string; nickname: string };
    readonly messages = new Map<number, Record<string, unknown>>();
    config: OneBotConfig;
    label = '';
    process: HookProcessInfo | null = null;
    private remembered = false;

    constructor(id: number) {
        this.id = id;
        // 10002 is the sample contact used by the message tutorial.
        this.account =
            id === 1
                ? { uin: DEMO_UIN, nickname: 'DEMO 小光' }
                : { uin: String(Number(DEMO_UIN) + id), nickname: `DEMO QQ ${id}` };
        this.config = demoConfig();
        if (id !== 1) this.config.networks.httpServers = [];
    }

    start(pid: number) {
        this.process = { ...demoProcess(), pid, account: this.remembered ? this.account : null };
        return { id: this.id, pid };
    }

    stop() {
        this.remembered = !!this.process?.account;
        this.process = null;
    }

    get online() {
        return this.process?.status === 'online';
    }

    get info(): QqWindow {
        return {
            id: this.id,
            label: this.label,
            state: this.process ? 'running' : 'stopped',
            pid: this.process?.pid ?? null,
        };
    }
}

export class DemoWindows {
    private nextPid = DEMO_PID;
    readonly slots: DemoWindow[] = [];
    readonly primary = this.launch();

    constructor() {
        this.primary.messages.set(100, {
            message_id: 100,
            user_id: 10002,
            message: [{ type: 'text', data: { text: 'DEMO sample message' } }],
            raw_message: 'DEMO sample message',
            time: 1784851200,
        });
    }

    launch() {
        const slot = new DemoWindow(this.slots.length + 1);
        this.slots.push(slot);
        this.start(slot);
        return slot;
    }

    start(slot: DemoWindow) {
        return slot.start(this.nextPid++);
    }

    byUin(uin: unknown) {
        return this.slots.find((slot) => slot.account.uin === uin);
    }

    get processes() {
        return this.slots.flatMap((slot) => slot.process ?? []);
    }
}
