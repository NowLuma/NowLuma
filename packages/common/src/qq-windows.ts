export const QQ_LABEL_LENGTH = 32;

export function validQqLabel(value: unknown): value is string {
    return typeof value === 'string' && value.length <= QQ_LABEL_LENGTH && !/\p{Cc}/u.test(value);
}

export function positiveId(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export interface StartedQq {
    id: number;
    pid: number;
}

export interface QqWindow {
    id: number;
    label: string;
    state: 'starting' | 'running' | 'stopping' | 'stopped' | 'recovering' | 'failed';
    pid: number | null;
}
