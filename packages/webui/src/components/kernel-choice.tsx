import { useId, useRef, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import {
    COMPAT_RISK_TEXT,
    COMPAT_RISK_TEXT_EN,
    COMPAT_RISK_VERSION,
    NATIVE_KERNEL_LABEL,
    NATIVE_KERNEL_LABEL_EN,
} from '@nowluma/common/kernel-display';
import { Modal } from '@/components/interior/modal';
import { Button } from '@/components/ui/button';
import { actionErrorMessage } from '@/contexts/ActionFeedbackContext';
import type { KernelCatalog, KernelChoiceInput } from '@/lib/api';
import { kernelErrorMessage, type PendingKernelChoice } from '@/hooks/use-kernel-choice';
import { useT } from '@/i18n';

export function KernelChoiceForm({
    uin,
    catalog,
    onConfirm,
    onCancel,
    onStop,
    onSubmittingChange,
}: {
    uin: string;
    catalog: KernelCatalog;
    onConfirm: (choice: KernelChoiceInput) => Promise<void>;
    onCancel?: () => void;
    onStop?: () => Promise<void>;
    onSubmittingChange?: (submitting: boolean) => void;
}) {
    const t = useT();
    const riskId = useId();
    const kernel = catalog.options.find((option) => option.id === 'compat');
    const [accepted, setAccepted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const busy = useRef(false);
    const canSubmit = kernel?.available && accepted;
    const riskText =
        catalog.riskVersion === COMPAT_RISK_VERSION && catalog.riskText === COMPAT_RISK_TEXT
            ? t(COMPAT_RISK_TEXT, COMPAT_RISK_TEXT_EN)
            : catalog.riskText;

    const submit = async (event: FormEvent) => {
        event.preventDefault();

        if (!canSubmit || busy.current) {
            return;
        }

        busy.current = true;
        setSubmitting(true);
        onSubmittingChange?.(true);
        setError(null);

        try {
            await onConfirm({
                kernel: 'compat',
                riskAccepted: true,
                riskVersion: catalog.riskVersion,
            });
        } catch (error) {
            setError(actionErrorMessage(error));
        } finally {
            busy.current = false;
            setSubmitting(false);
            onSubmittingChange?.(false);
        }
    };

    return (
        <form
            onSubmit={(event) => {
                void submit(event);
            }}
            className="flex flex-col gap-4"
        >
            <p className="text-sm font-medium">
                {kernel?.label === NATIVE_KERNEL_LABEL
                    ? t(NATIVE_KERNEL_LABEL, NATIVE_KERNEL_LABEL_EN)
                    : kernel?.label}
            </p>
            {!kernel?.available && (
                <p role="alert" className="text-sm text-destructive">
                    {kernel?.reason || t('当前没有可用内核', 'No kernel available')}
                </p>
            )}
            <div id={riskId} className="space-y-2 text-sm leading-relaxed">
                <p>{riskText}</p>
                <p className="text-xs text-muted-foreground">
                    {t(
                        `风险说明版本 ${catalog.riskVersion} · 仅对 QQ ${uin} 生效`,
                        `Risk disclosure version ${catalog.riskVersion} · Applies only to QQ ${uin}`,
                    )}
                </p>
            </div>
            <label className="flex min-h-11 items-start gap-3 rounded-xl border border-border bg-card/50 px-4 py-3 text-sm leading-relaxed">
                <input
                    type="checkbox"
                    checked={accepted}
                    disabled={!kernel?.available || submitting}
                    onChange={(event) => setAccepted(event.target.checked)}
                    aria-describedby={riskId}
                    className="mt-1 size-4 shrink-0 accent-current focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span>
                    {t(
                        '我已阅读并确认此账号的接入风险',
                        'I understand the risks of connecting this account',
                    )}
                </span>
            </label>
            {error ? (
                <p role="alert" className="text-sm text-destructive">
                    {kernelErrorMessage(error, t)}
                </p>
            ) : null}
            <div className="grid gap-3 sm:flex sm:items-center sm:justify-end">
                {onCancel ? (
                    <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={onCancel}
                    >
                        {t('取消', 'Cancel')}
                    </Button>
                ) : null}
                {/* Stop can wait for a dispatched save; Cancel must not interrupt it. */}
                {onStop ? (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                            void onStop();
                        }}
                    >
                        {t('停止接入', 'Stop connecting')}
                    </Button>
                ) : null}
                <Button
                    type="submit"
                    disabled={!canSubmit || submitting}
                    className="h-11 sm:min-w-36"
                >
                    {submitting ? (
                        <>
                            <Loader2 className="size-4 animate-spin" />
                            {t('保存中…', 'Saving…')}
                        </>
                    ) : (
                        t('确认并接入', 'Confirm and connect')
                    )}
                </Button>
            </div>
        </form>
    );
}

export function KernelChoiceDialog({
    choice,
    onStop,
}: {
    choice: PendingKernelChoice;
    onStop?: () => Promise<void>;
}) {
    const t = useT();
    const [submitting, setSubmitting] = useState(false);

    return (
        <Modal
            open
            onClose={() => {
                if (!submitting) {
                    choice.cancel();
                }
            }}
            title={t('确认接入账号', 'Confirm account connection')}
            description={`${choice.target.nickname || 'QQ'} · QQ ${choice.target.uin}`}
            closeLabel={t('取消接入', 'Cancel connection')}
            showClose={!submitting}
            closeOnEscape={!submitting}
            closeOnBackdrop={!submitting}
            maxWidth={560}
            maxHeight="min(86dvh, 720px)"
        >
            <KernelChoiceForm
                key={`${choice.target.uin}:${choice.catalog.riskVersion}`}
                uin={choice.target.uin}
                catalog={choice.catalog}
                onConfirm={choice.confirm}
                onCancel={choice.cancel}
                onStop={choice.target.injected ? onStop : undefined}
                onSubmittingChange={setSubmitting}
            />
        </Modal>
    );
}
