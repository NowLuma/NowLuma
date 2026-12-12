import { useEffect, useState } from 'react';
import type { QqWindow } from '@nowluma/common/qq-windows';
import { useAppState } from '@/contexts/AppStateContext';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n';

/** Reconcile on the same process snapshots as the session list, including SSE and manual refresh. */
export function useQqWindows() {
    const { processList } = useAppState();
    const { processes } = useApi();
    const t = useT();
    const [windows, setWindows] = useState<QqWindow[]>();
    const [failed, setFailed] = useState(false);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        void processes.windows(signal).then(
            (next) => {
                if (signal.aborted) {
                    return;
                }

                setWindows(next);
                setFailed(false);
            },
            () => {
                if (!signal.aborted) {
                    setFailed(true);
                }
            },
        );
        return () => controller.abort();
    }, [processes, processList, revision]);
    return {
        windows,
        error: failed ? t('读取 QQ 窗口失败', 'Could not load QQ windows') : null,
        reload: () => setRevision((value) => value + 1),
    };
}
