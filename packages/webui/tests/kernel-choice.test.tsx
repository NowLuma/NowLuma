import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FormEvent, ReactElement } from 'react';
import {
    kernelDisplayCatalog,
    NATIVE_KERNEL_LABEL,
    NATIVE_KERNEL_LABEL_EN,
} from '@nowluma/common/kernel-display';
import { KernelChoiceDialog, KernelChoiceForm } from '../src/components/kernel-choice';
import { demoKernelCatalog } from '../src/demo/fixtures';
import { LocaleProvider, translator, useT } from '../src/i18n';
import type * as I18n from '../src/i18n';
import { elements, hookHost } from './helpers/hook-host';

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()) }));
const locale = vi.hoisted(() => ({ language: 'zh' as I18n.Language }));
vi.mock('@/i18n', async (original) => {
    const actual = await original<typeof I18n>();
    return { ...actual, useT: vi.fn(actual.useT) };
});

const catalog = demoKernelCatalog();
afterEach(() => {
    locale.language = 'zh';
    vi.restoreAllMocks();
});

function formCallbacks(
    onConfirm = vi.fn(async (): Promise<void> => undefined),
    onStop?: () => Promise<void>,
) {
    const host = hookHost();
    const onCancel = vi.fn();

    const render = () => {
        vi.mocked(useT).mockReturnValueOnce(translator(locale.language));
        return host.render(() =>
            KernelChoiceForm({ uin: '10001', catalog, onConfirm, onCancel, onStop }),
        );
    };

    const acknowledge = () => {
        const checkbox = elements(render()).find((element) => element.props.type === 'checkbox')!;
        (checkbox.props.onChange as (event: unknown) => void)({ target: { checked: true } });
    };

    const submit = () =>
        (render().props.onSubmit as (event: FormEvent) => void)({
            preventDefault: vi.fn(),
        } as unknown as FormEvent);
    const submitButton = () =>
        elements(render()).find((element) => element.props.type === 'submit')!;
    return { render, acknowledge, submit, submitButton, onConfirm, onCancel };
}

describe('KernelChoiceForm', () => {
    it('keeps the DEMO catalog identical to the shared display catalog', () => {
        expect(demoKernelCatalog()).toEqual(kernelDisplayCatalog());
        expect(demoKernelCatalog().riskVersion).toBe('compat-risk-1');
    });

    it('names the only available kernel and requires explicit consent for this account and risk version', () => {
        const onConfirm = vi.fn();
        const html = renderToStaticMarkup(
            <KernelChoiceForm uin="10001" catalog={catalog} onConfirm={onConfirm} />,
        );
        expect(html).toContain(NATIVE_KERNEL_LABEL);
        expect(html).toContain(catalog.riskText);
        expect(html).not.toContain('type="radio"');
        expect(html).toContain(`风险说明版本 ${catalog.riskVersion} · 仅对 QQ 10001 生效`);
        expect(html).toContain('不免除依法不可免除的责任');
        expect(html).toContain('不改变 GPL 源码许可');
        expect(html).not.toContain('checked=""');
        expect(html).toMatch(
            /<input(?=[^>]*type="checkbox")(?=[^>]*aria-describedby=)(?![^>]*disabled)[^>]*>/,
        );
        expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>/);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('translates the known disclosure without substituting unfamiliar catalog values', () => {
        const translated = renderToStaticMarkup(
            <LocaleProvider fixed="en">
                <KernelChoiceForm
                    uin="10001"
                    catalog={catalog}
                    onConfirm={vi.fn()}
                    onCancel={vi.fn()}
                />
            </LocaleProvider>,
        );
        expect(translated).toContain(NATIVE_KERNEL_LABEL_EN);
        expect(translated).toContain('account, data security, and legal risks');
        expect(translated).toContain(
            'does not waive liability that cannot be waived by law or change the GPL license',
        );
        expect(translated).toContain(
            `Risk disclosure version ${catalog.riskVersion} · Applies only to QQ 10001`,
        );
        expect(translated).toContain('I understand the risks of connecting this account');
        expect(translated).toContain('Cancel');
        expect(translated).not.toContain('checked=""');

        const customCatalog = {
            ...catalog,
            options: catalog.options.map((option) => ({
                ...option,
                label: '服务端标签',
                reason: '服务端原因',
                available: false,
            })),
            riskText: '服务器风险披露',
        };
        const original = renderToStaticMarkup(
            <LocaleProvider fixed="en">
                <KernelChoiceForm uin="10001" catalog={customCatalog} onConfirm={vi.fn()} />
            </LocaleProvider>,
        );
        expect(original).toContain('服务端标签');
        expect(original).toContain('服务端原因');
        expect(original).toContain('服务器风险披露');
        expect(original).not.toContain('account, data security, and legal risks');
    });

    it('needs a fresh acknowledgment before one exact save', async () => {
        const form = formCallbacks();
        form.submit();
        expect(form.onConfirm).not.toHaveBeenCalled();
        expect(form.submitButton().props.disabled).toBe(true);
        form.acknowledge();
        locale.language = 'en';
        expect(form.submitButton().props.children).toBe('Confirm and connect');
        expect(form.submitButton().props.disabled).toBe(false);
        form.submit();
        form.submit();
        await vi.waitFor(() => expect(form.onConfirm).toHaveBeenCalledTimes(1));
        expect(form.onConfirm).toHaveBeenCalledWith({
            kernel: 'compat',
            riskAccepted: true,
            riskVersion: catalog.riskVersion,
        });
    });

    it('cancel does not submit, and a failed save remains visible without automatic retry', async () => {
        const form = formCallbacks(vi.fn().mockRejectedValue(new Error('策略存储失败')));
        const cancel = elements(form.render()).find(
            (element) => element.props.onClick === form.onCancel,
        )!;
        (cancel.props.onClick as () => void)();
        expect(form.onCancel).toHaveBeenCalledTimes(1);
        expect(form.onConfirm).not.toHaveBeenCalled();
        form.acknowledge();
        form.submit();
        await vi.waitFor(() =>
            expect(
                elements(form.render()).find((element) => element.props.role === 'alert')?.props
                    .children,
            ).toContain('策略存储失败'),
        );
        expect(form.onConfirm).toHaveBeenCalledTimes(1);
        expect(form.submitButton().props.disabled).toBe(false);
    });

    it('keeps Stop distinct from Cancel without accepting or submitting a kernel choice', async () => {
        const onStop = vi.fn(async () => undefined);
        const form = formCallbacks(undefined, onStop);
        const stop = elements(form.render()).find(
            (element) => element.props.children === '停止接入',
        )!;
        expect(stop.props.disabled).not.toBe(true);
        (stop.props.onClick as () => void)();
        await vi.waitFor(() => expect(onStop).toHaveBeenCalledTimes(1));
        expect(form.onCancel).not.toHaveBeenCalled();
        expect(form.onConfirm).not.toHaveBeenCalled();
        expect(form.submitButton().props.disabled).toBe(true);
    });

    it('allows Stop intent during a pending save while ordinary Cancel remains locked', async () => {
        let finishSave!: () => void;
        const onStop = vi.fn(async () => undefined);
        const form = formCallbacks(
            vi.fn(
                () =>
                    new Promise<void>((resolve) => {
                        finishSave = resolve;
                    }),
            ),
            onStop,
        );
        form.acknowledge();
        form.submit();
        const controls = elements(form.render());
        const cancel = controls.find((element) => element.props.onClick === form.onCancel)!;
        const stop = controls.find((element) => element.props.children === '停止接入')!;
        expect(cancel.props.disabled).toBe(true);
        expect(stop.props.disabled).not.toBe(true);
        (stop.props.onClick as () => void)();
        await vi.waitFor(() => expect(onStop).toHaveBeenCalledTimes(1));
        expect(form.onConfirm).toHaveBeenCalledTimes(1);
        finishSave();
        await vi.waitFor(() => expect(form.submitButton().props.disabled).toBe(false));
    });

    it('another account form never inherits the previous acknowledgment', () => {
        const form = formCallbacks();
        form.acknowledge();
        expect(form.submitButton().props.disabled).toBe(false);
        vi.restoreAllMocks();
        const html = renderToStaticMarkup(
            <KernelChoiceForm uin="20002" catalog={catalog} onConfirm={vi.fn()} />,
        );
        expect(html).toContain('仅对 QQ 20002 生效');
        expect(html).not.toContain('checked=""');
        expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>/);
    });

    it('blocks connection when the compatible kernel is unavailable', () => {
        const unavailable = {
            ...catalog,
            options: catalog.options.filter((option) => option.id !== 'compat'),
        };
        const html = renderToStaticMarkup(
            <KernelChoiceForm uin="10001" catalog={unavailable} onConfirm={vi.fn()} />,
        );
        expect(html).toContain('当前没有可用内核');
        expect(html).toMatch(/<input(?=[^>]*type="checkbox")(?=[^>]*disabled="")[^>]*>/);
        expect(html).toMatch(/<button(?=[^>]*type="submit")(?=[^>]*disabled="")[^>]*>/);
    });
});

describe('KernelChoiceDialog', () => {
    it.each([true, false])('offers Stop only for an already injected target (%s)', (injected) => {
        const host = hookHost();
        const onStop = vi.fn(async () => undefined);
        vi.mocked(useT).mockReturnValueOnce(translator(locale.language));
        const tree = host.render(() =>
            KernelChoiceDialog({
                choice: {
                    target: { pid: 4242, path: '/DEMO/QQ', uin: '10001', nickname: 'A', injected },
                    catalog,
                    cancel: vi.fn(),
                    confirm: vi.fn(),
                },
                onStop,
            }),
        );
        const form = tree.props.children as ReactElement<{ onStop?: () => Promise<void> }>;
        expect(form.props.onStop).toBe(injected ? onStop : undefined);
    });
    it('uses the accessible house Modal and routes every close path to the same cancellation', () => {
        const host = hookHost();
        const cancel = vi.fn();
        vi.mocked(useT).mockReturnValueOnce(translator(locale.language));
        const tree = host.render(() =>
            KernelChoiceDialog({
                choice: {
                    target: {
                        pid: 4242,
                        path: '/DEMO/QQ',
                        uin: '10001',
                        nickname: 'A',
                        injected: false,
                    },
                    catalog,
                    cancel,
                    confirm: vi.fn(),
                },
            }),
        );
        expect(tree.props.open).toBe(true);
        expect(tree.props.title).toBe('确认接入账号');
        expect(tree.props.description).toContain('10001');
        expect(tree.props.closeLabel).toBe('取消接入');
        expect(tree.props.closeOnEscape).toBe(true);
        expect(tree.props.closeOnBackdrop).toBe(true);
        tree.props.onClose();
        expect(cancel).toHaveBeenCalledTimes(1);
        const child = tree.props.children as ReactElement<{ onCancel: () => void }>;
        child.props.onCancel();
        expect(cancel).toHaveBeenCalledTimes(2);
    });
});
