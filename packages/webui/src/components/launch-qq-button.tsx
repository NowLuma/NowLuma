import { useRef, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { actionErrorMessage, useActionFeedback } from '@/contexts/ActionFeedbackContext';
import { useT } from '@/i18n';
import { ApiError, useApi } from '@/lib/api';

export function LaunchQqButton({ refresh }: { refresh: () => void }) {
    const api = useApi();
    const t = useT();
    const { runAction } = useActionFeedback();
    const pending = useRef(false);
    const [busy, setBusy] = useState(false);

    const launch = async () => {
        if (pending.current) {
            return;
        }

        pending.current = true;
        setBusy(true);

        try {
            await runAction(
                {
                    title: t('正在启动 QQ', 'Starting QQ'),
                    successTitle: t('新 QQ 已启动', 'Another QQ started'),
                    successDetail: t('打开 QQ 桌面继续。', 'Continue in the QQ desktop.'),
                    errorTitle: t('启动 QQ 失败', 'Could not start QQ'),
                    errorDetail: (error) => {
                        if (error instanceof ApiError) {
                            switch (error.code) {
                                case 'QQ_INSTANCE_LIMIT':
                                    return t(
                                        '已打开四个 QQ。',
                                        'Four QQ clients are already open.',
                                    );
                                case 'QQ_LAUNCH_FAILED':
                                    return t('请查看运行日志。', 'Check the runtime log.');
                                case 'REQUEST_TIMEOUT':
                                    return t(
                                        '请求超时，请先查看 QQ 桌面。',
                                        'Request timed out. Check the QQ desktop first.',
                                    );
                            }
                        }

                        return actionErrorMessage(error, t);
                    },
                },
                () => api.processes.launch(),
            );
            refresh();
        } catch {
            // Action feedback owns the launch result.
        } finally {
            pending.current = false;
            setBusy(false);
        }
    };

    return (
        <Button
            variant="glass"
            size="sm"
            onClick={() => void launch()}
            disabled={busy}
            aria-busy={busy}
        >
            {busy ? (
                <Loader2 aria-hidden="true" className="size-3.5 motion-safe:animate-spin" />
            ) : (
                <Plus aria-hidden="true" className="size-3.5" />
            )}
            {busy ? t('启动中…', 'Starting…') : t('新开 QQ', 'Open another QQ')}
        </Button>
    );
}
