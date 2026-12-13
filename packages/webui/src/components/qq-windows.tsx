import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, Loader2, Pencil, Play, Square } from 'lucide-react';
import { QQ_LABEL_LENGTH, type QqWindow } from '@nowluma/common/qq-windows';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LaunchQqButton } from '@/components/launch-qq-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActionFeedback, actionErrorMessage } from '@/contexts/ActionFeedbackContext';
import { useAppState } from '@/contexts/AppStateContext';
import { useQqWindows } from '@/hooks/use-qq-windows';
import { useT } from '@/i18n';
import { useApi, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

const states: Record<QqWindow['state'], [string, string]> = {
    starting: ['启动中', 'Starting'],
    running: ['运行中', 'Running'],
    stopping: ['正在停止', 'Stopping'],
    stopped: ['已停止', 'Stopped'],
    recovering: ['正在恢复', 'Recovering'],
    failed: ['启动失败', 'Failed to start'],
};

interface WindowRowProps {
    item: QqWindow;
    account?: string;
    openNext: boolean;
    onOpened: () => void;
    onStart: (id: number) => void;
    onEdit: (action: 'rename' | 'stop', item: QqWindow) => void;
    busy: boolean;
}

function WindowRow({ item, account, openNext, onOpened, onEdit, onStart, busy }: WindowRowProps) {
    const t = useT();
    const link = useRef<HTMLAnchorElement>(null);
    const { id, label, state } = item;
    const title = label || `QQ ${id}`;
    const rename = t(`重命名 ${title}`, `Rename ${title}`);
    const stop = t(`停止 ${title}`, `Stop ${title}`);
    const running = state === 'running';
    const retry = state === 'failed';
    const start = retry ? t('重试', 'Retry') : t('重新启动', 'Start again');
    useEffect(() => {
        if (openNext && link.current) {
            link.current.focus();
            onOpened();
        }
    }, [openNext, onOpened]);

    return (
        <li className="flex min-w-0 flex-wrap items-center gap-x-2 border-t py-2">
            <div className="min-w-0 flex-1 basis-24">
                <div className="flex items-center gap-2">
                    <span
                        aria-hidden
                        className={cn(
                            'size-1.5 shrink-0 rounded-full bg-muted-foreground/50',
                            running && 'bg-success',
                            retry && 'bg-destructive',
                        )}
                    />
                    <span className="truncate font-medium" title={title}>
                        {title}
                    </span>
                </div>
                <div
                    className={cn(
                        'ml-3.5 flex flex-wrap gap-x-1 text-xs text-muted-foreground',
                        retry && 'text-destructive',
                    )}
                >
                    {t(...states[state])}
                    {account && <span className="break-all">QQ {account}</span>}
                </div>
            </div>
            <div className="ml-auto flex items-center gap-1">
                <Button
                    variant="ghost"
                    size="icon-sm"
                    title={rename}
                    aria-label={rename}
                    disabled={busy}
                    onClick={() => onEdit('rename', item)}
                >
                    <Pencil aria-hidden />
                </Button>
                {(running || state === 'recovering') && (
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        title={stop}
                        aria-label={stop}
                        disabled={busy}
                        onClick={() => onEdit('stop', item)}
                    >
                        <Square aria-hidden />
                    </Button>
                )}
                {running ? (
                    <Button variant="glass" size="sm" asChild>
                        <a
                            ref={link}
                            href={`/desktop/#qq=${id}`}
                            data-qq-window={id}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t(`打开窗口：${title}`, `Open window: ${title}`)}
                        >
                            <ExternalLink aria-hidden />
                            {t('打开窗口', 'Open window')}
                        </a>
                    </Button>
                ) : state === 'stopped' || retry ? (
                    <Button
                        variant="glass"
                        size="sm"
                        disabled={busy}
                        aria-label={`${start} ${title}`}
                        onClick={() => onStart(id)}
                    >
                        {busy ? (
                            <Loader2 className="motion-safe:animate-spin" aria-hidden />
                        ) : (
                            <Play aria-hidden />
                        )}
                        {start}
                    </Button>
                ) : (
                    <Loader2 className="mx-3 size-4 motion-safe:animate-spin" aria-hidden />
                )}
            </div>
        </li>
    );
}

type Edit = { action: 'rename' | 'stop'; item: QqWindow };

export function QqWindows() {
    const t = useT();
    const { processes } = useApi();
    const { runAction } = useActionFeedback();
    const { processList, refreshProcesses } = useAppState();
    const { windows, error, reload } = useQqWindows();
    const [expanded, setExpanded] = useState(true);
    const [focus, setFocus] = useState<number>();
    const [starting, setStarting] = useState<number>();
    const [failure, setFailure] = useState('');
    const [edit, setEdit] = useState<Edit>();
    const [label, setLabel] = useState('');
    const accounts = new Map(
        processList.map((proc) => [proc.pid, proc.loggedIn ? proc.uin : proc.account?.uin]),
    );

    const reveal = (id: number) => {
        setExpanded(true);
        setFocus(id);
        setFailure('');
        refreshProcesses();
    };

    const start = async (id: number) => {
        setStarting(id);

        try {
            await runAction(
                {
                    title: t('正在启动 QQ', 'Starting QQ'),
                    successTitle: t('QQ 已启动', 'QQ started'),
                    errorTitle: t('启动失败', 'Could not start QQ'),
                },
                () => processes.startWindow(id),
            );
            reveal(id);
        } catch (caught) {
            setFailure(actionErrorMessage(caught, t));
            reload();
        } finally {
            setStarting(undefined);
        }
    };

    const renaming = edit?.action === 'rename';
    const name = edit?.item.label || `QQ ${edit?.item.id}`;

    const confirm = async () => {
        if (!edit) {
            return;
        }

        const { id, pid } = edit.item;

        try {
            if (renaming) {
                await processes.renameWindow(id, label.trim());
            } else {
                await processes.stopWindow(id, pid);
            }

            setFailure('');
            refreshProcesses();
        } catch (caught) {
            reload();

            if (caught instanceof ApiError && caught.status === 409) {
                throw new Error(
                    t('窗口状态已变化，请重新选择。', 'The window changed. Select it again.'),
                    { cause: caught },
                );
            }

            throw caught;
        }
    };

    return (
        <section aria-label={t('QQ 窗口', 'QQ windows')} className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <Button
                    size="sm"
                    variant="ghost"
                    className="-ml-2"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    <ChevronDown
                        aria-hidden
                        className={cn(
                            'motion-safe:transition-transform',
                            !expanded && '-rotate-90',
                        )}
                    />
                    {t('QQ 窗口', 'QQ windows')}
                    <span className="tabular-nums text-muted-foreground">{windows?.length}</span>
                </Button>
                <LaunchQqButton onLaunch={reveal} />
            </div>
            {(error || failure) && (
                <div role="alert" className="cp-inline-notice items-center text-destructive">
                    {error || failure}
                    {error && (
                        <Button size="sm" variant="glass" onClick={reload}>
                            {t('重试', 'Retry')}
                        </Button>
                    )}
                </div>
            )}
            {expanded && (
                <ul>
                    {windows?.map((item) => (
                        <WindowRow
                            key={item.id}
                            item={item}
                            openNext={item.id === focus}
                            onOpened={() => setFocus(undefined)}
                            account={item.pid ? accounts.get(item.pid) : undefined}
                            busy={starting === item.id}
                            onStart={(id) => void start(id)}
                            onEdit={(action, target) => {
                                setLabel(target.label);
                                setEdit({ action, item: target });
                            }}
                        />
                    ))}
                </ul>
            )}
            <ConfirmDialog
                open={!!edit}
                onOpenChange={(open) => {
                    if (!open) {
                        setEdit(undefined);
                    }
                }}
                title={
                    renaming
                        ? t('重命名窗口', 'Rename window')
                        : t(`停止 ${name}？`, `Stop ${name}?`)
                }
                description={
                    renaming
                        ? undefined
                        : t(
                              '这个 QQ 将退出，登录资料和设置会保留。',
                              'QQ will quit. Sign-in data and settings will be kept.',
                          )
                }
                content={
                    renaming && (
                        <Input
                            aria-label={t('窗口名称', 'Window name')}
                            placeholder={`QQ ${edit.item.id}`}
                            maxLength={QQ_LABEL_LENGTH}
                            value={label}
                            onChange={(event) => setLabel(event.target.value)}
                        />
                    )
                }
                destructive={!renaming}
                confirmText={renaming ? t('保存', 'Save') : t('停止', 'Stop')}
                confirmDisabled={renaming && label.trim() === edit.item.label}
                activity={
                    renaming
                        ? {
                              title: t('正在保存', 'Saving'),
                              successTitle: t('名称已更新', 'Window renamed'),
                              errorTitle: t('保存失败', 'Could not save'),
                          }
                        : {
                              title: t('正在停止 QQ', 'Stopping QQ'),
                              successTitle: t('QQ 已停止', 'QQ stopped'),
                              errorTitle: t('停止失败', 'Could not stop QQ'),
                          }
                }
                onConfirm={confirm}
            />
        </section>
    );
}
