import {
    positiveId,
    validQqLabel,
    type QqWindow,
    type StartedQq,
} from '@nowluma/common/qq-windows';
import { ApiError } from './types';

function invalidResponse(): never {
    throw new ApiError(502, 'QQ 窗口信息无效', 'INVALID_RESPONSE');
}

export function readQqWindows({ instances }: { instances?: QqWindow[] }): QqWindow[] {
    if (!Array.isArray(instances)) {
        invalidResponse();
    }

    const ids = new Set<number>();

    for (const item of instances) {
        if (!positiveId(item?.id) || ids.has(item.id) || !validQqLabel(item.label)) {
            invalidResponse();
        }

        ids.add(item.id);

        switch (item.state) {
            case 'stopped':
            case 'failed':
            case 'recovering':
                if (item.pid !== null) {
                    invalidResponse();
                }

                break;
            case 'starting':
            case 'running':
            case 'stopping':
                if (!positiveId(item.pid)) {
                    invalidResponse();
                }

                break;
            default:
                invalidResponse();
        }
    }

    return instances;
}

export function readStartedQq(result: StartedQq, expected?: number): StartedQq {
    if (
        !positiveId(result.id) ||
        !positiveId(result.pid) ||
        (expected !== undefined && expected !== result.id)
    ) {
        invalidResponse();
    }

    return result;
}

export function requireQqSuccess(result: { success: boolean }): void {
    if (result.success !== true) {
        invalidResponse();
    }
}
