import { useEffect, useState } from 'react';
import { Activity, MessageSquare, RefreshCw } from 'lucide-react';
import { useApi } from '@/lib/api';
import { useT } from '@/i18n';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Button } from '@/components/ui/button';
import {
    feedback,
    notifyReporting,
    preferenceChanged,
    requestReporting,
    type ReportingSettings,
} from '@/telemetry/preferences';
import { Group, SettingRow } from './settings-controls';

export function TelemetryPanel() {
    const t = useT();
    const api = useApi();
    const [settings, setSettings] = useState<ReportingSettings>();
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState<'read' | 'save' | 'feedback'>();
    const [attempt, setAttempt] = useState(0);
    const label = t('帮助我们改进体验', 'Help us improve NowLuma');
    useEffect(() => {
        let pending = true;
        const receive = (data: ReportingSettings) => {
            pending = false;
            setSettings(data);
            setFailure((previous) => (previous === 'read' ? undefined : previous));
        };
        const synced = (event: Event) => receive((event as CustomEvent<ReportingSettings>).detail);
        preferenceChanged.addEventListener('synced', synced);
        void requestReporting(api).then(
            (data) => {
                if (pending) receive(data);
            },
            () => {
                if (pending) setFailure('read');
            },
        );
        return () => {
            pending = false;
            preferenceChanged.removeEventListener('synced', synced);
        };
    }, [api, attempt]);
    async function change(enabled: boolean) {
        setBusy(true);
        setFailure(undefined);
        try {
            const saved = await requestReporting(api, enabled);
            notifyReporting(saved);
            setSettings(saved);
        } catch {
            setFailure('save');
        } finally {
            setBusy(false);
        }
    }
    async function openFeedback() {
        setFailure(undefined);
        try {
            if (!feedback.open) throw new Error('Feedback unavailable');
            await feedback.open(t('zh', 'en') === 'zh');
        } catch {
            setFailure('feedback');
        }
    }
    return (
        <Group title={t('隐私与反馈', 'Privacy and feedback')} icon={Activity}>
            <SettingRow
                layout="inline"
                label={label}
                hint={t(
                    '开启后，Sentry 会收到诊断数据和遮罩后的操作回放，PostHog 会统计使用情况和 QQ 收信条数。两者共用同一个随机安装标识。',
                    'When on, Sentry receives diagnostics and masked replays, and PostHog receives usage data and QQ message counts. Both use the same random installation ID.',
                )}
            >
                <ToggleSwitch
                    ariaLabel={label}
                    value={settings?.enabled ?? false}
                    disabled={!settings || busy}
                    onChange={change}
                />
            </SettingRow>
            {settings?.enabled && settings.dsn && (
                <div className="py-3">
                    <Button variant="glass" size="sm" onClick={openFeedback} disabled={busy}>
                        <MessageSquare className="size-4" />
                        {t('反馈问题', 'Report a problem')}
                    </Button>
                </div>
            )}
            {failure && (
                <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
                    {failure === 'read'
                        ? t('设置加载失败', 'Could not load this setting')
                        : failure === 'save'
                          ? t('保存失败，请重试', 'Could not save. Try again.')
                          : t('反馈表单暂时无法打开', 'Could not open feedback')}
                    {failure === 'read' && (
                        <Button variant="ghost" onClick={() => setAttempt((v) => v + 1)}>
                            <RefreshCw className="size-4" />
                            {t('重试', 'Retry')}
                        </Button>
                    )}
                </div>
            )}
        </Group>
    );
}
