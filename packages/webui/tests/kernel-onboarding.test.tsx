import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '@nowluma/common/webui-appearance';
import App from '../src/App';
import { DisplayEffectsOnboardingStep } from '../src/components/display-effects';
import { buildRequiredOnboardingStepIds } from '../src/components/pages/onboarding-steps';
import type { ApiClient } from '../src/lib/api/types';
import type * as I18n from '../src/i18n';
import { elements, hookHost } from './helpers/hook-host';

const mocks = vi.hoisted(() => ({
    api: {
        status: vi.fn(),
        mustChangePassword: vi.fn(),
        me: vi.fn(),
        changePassword: vi.fn(),
        logout: vi.fn(),
        agreements: { get: vi.fn(), recordConsent: vi.fn() },
        kernel: { catalog: vi.fn(), get: vi.fn(), save: vi.fn() },
        processes: { list: vi.fn(), load: vi.fn(), refresh: vi.fn() },
    },
    runAction: vi.fn(async (_options: unknown, action: () => Promise<unknown>) => action()),
    setAppearancePreview: vi.fn(),
    router: {
        history: {
            subscribe: vi.fn<(listener: () => void) => () => void>(() => vi.fn()),
            replace: vi.fn(),
            location: { pathname: '/', search: '', hash: '' },
        },
        navigate: vi.fn(),
    },
}));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()) }));
vi.mock('@/i18n', async (original) => {
    const locale = await original<typeof I18n>();
    return { ...locale, useT: () => locale.defaultTranslate };
});
vi.mock('@/lib/api', async (load) => ({
    ...(await load<Record<string, unknown>>()),
    useApi: () => mocks.api,
}));
vi.mock('@/contexts/ActionFeedbackContext', async (load) => ({
    ...(await load<Record<string, unknown>>()),
    useActionFeedback: () => ({ runAction: mocks.runAction }),
}));
vi.mock('@/contexts/ThemeContext', async (load) => ({
    ...(await load<Record<string, unknown>>()),
    useTheme: () => ({
        appearance: DEFAULT_APPEARANCE,
        setAppearancePreview: mocks.setAppearancePreview,
    }),
}));
vi.mock('@/components/interior/skeleton-swap', async (load) => ({
    ...(await load<Record<string, unknown>>()),
    useSkeletonSwap: () => ({ showSkeleton: false }),
}));
vi.mock('@/hooks/use-media-query', () => ({ useFinePointer: () => false }));
vi.mock('@/router', () => ({ appRouter: mocks.router }));

const agreements = {
    version: 'fixture-document-version',
    documents: [],
    consentRequired: false,
    consent: null,
};
let authHost: ReturnType<typeof hookHost>;
let gateHost: ReturnType<typeof hookHost>;
const named = (tree: ReactNode, name: string) =>
    elements(tree).find(
        (element) => typeof element.type === 'function' && element.type.name === name,
    );
const invoke = (element: ReactElement<Record<string, unknown>>) =>
    (element.type as (props: Record<string, unknown>) => ReactNode)(element.props);
const auth = () =>
    authHost.render(() =>
        invoke(named(App({ client: mocks.api as unknown as ApiClient }), 'AuthBoundary')!),
    );
const gate = (element: ReactElement<Record<string, unknown>>) =>
    gateHost.render(() => invoke(element)) as ReactElement<Record<string, unknown>>;

beforeEach(() => {
    vi.clearAllMocks();
    authHost = hookHost();
    gateHost = hookHost();
    vi.stubGlobal('window', {
        location: { pathname: '/', search: '', hash: '', href: 'https://fixture.invalid/' },
        history: { state: null, replaceState: vi.fn() },
        sessionStorage: { getItem: vi.fn(() => null), setItem: vi.fn(), removeItem: vi.fn() },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    });
    mocks.api.status.mockResolvedValue(true);
    mocks.api.mustChangePassword.mockResolvedValue(false);
    mocks.api.me.mockResolvedValue({ status: '已授权' });
    mocks.api.agreements.get.mockResolvedValue(agreements);
});
afterEach(() => {
    authHost.unmount();
    gateHost.unmount();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('AuthBoundary kernel onboarding activation', () => {
    it('does not append a wizard on an already configured authenticated tab', async () => {
        auth();
        await vi.waitFor(() => expect(named(auth(), 'RouterProvider')).toBeDefined());
        expect(named(auth(), 'OnboardingGate')).toBeUndefined();
        expect(mocks.api.kernel.catalog).not.toHaveBeenCalled();
        expect(mocks.api.processes.list).not.toHaveBeenCalled();
    });

    it('opens the dashboard after notices, password and display preferences without querying QQ', async () => {
        mocks.api.agreements.get.mockResolvedValue({ ...agreements, consentRequired: true });
        mocks.api.mustChangePassword.mockResolvedValue(true);
        auth();
        await vi.waitFor(() => expect(named(auth(), 'OnboardingGate')).toBeDefined());
        let active = named(auth(), 'OnboardingGate')!;
        expect(active.props.needsConsent).toBe(true);
        expect(active.props.mustChangePassword).toBe(true);
        const wizard = gate(active);
        const additional = wizard.props.additionalSteps as {
            id: string;
            canSkip: boolean;
            hideAdvance: boolean;
            content: ReactElement;
        }[];
        expect(additional).toMatchObject([
            { id: 'display-effects', canSkip: false, hideAdvance: true },
        ]);
        expect([
            ...buildRequiredOnboardingStepIds({ needsConsent: true, mustChangePassword: true }),
            ...additional.map((entry) => entry.id),
        ]).toEqual(['agreements', 'password', 'display-effects']);
        expect(additional[0].content.type).toBe(DisplayEffectsOnboardingStep);
        expect(mocks.api.kernel.get).not.toHaveBeenCalled();
        expect(mocks.api.processes.list).not.toHaveBeenCalled();

        (active.props.onConsentComplete as () => void)();
        active = named(auth(), 'OnboardingGate')!;
        (active.props.onPasswordComplete as () => void)();
        active = named(auth(), 'OnboardingGate')!;
        expect(active.props.needsConsent).toBe(false);
        expect(active.props.mustChangePassword).toBe(false);
        expect(gate(active).props.additionalSteps).toBe(additional);
        (active.props.onComplete as () => void)();
        expect(named(auth(), 'OnboardingGate')).toBeUndefined();
    });

    it('exiting a read-only replay does not clear real instruction/password requirements', async () => {
        Object.assign(window.location, {
            pathname: '/onboarding',
            search: '?mode=developer',
            href: 'https://fixture.invalid/onboarding?mode=developer',
        });
        mocks.api.agreements.get.mockResolvedValue({ ...agreements, consentRequired: true });
        mocks.api.mustChangePassword.mockResolvedValue(true);
        auth();
        await vi.waitFor(() => expect(named(auth(), 'OnboardingGate')).toBeDefined());
        (named(auth(), 'OnboardingGate')!.props.onComplete as () => void)();
        Object.assign(window.location, {
            pathname: '/',
            search: '',
            href: 'https://fixture.invalid/',
        });
        mocks.router.history.subscribe.mock.calls[0][0]();
        const live = named(auth(), 'OnboardingGate')!;
        expect(live.props.replay).toBe(false);
        expect(live.props.needsConsent).toBe(true);
        expect(live.props.mustChangePassword).toBe(true);
        expect(named(auth(), 'RouterProvider')).toBeUndefined();
        expect(mocks.api.processes.list).not.toHaveBeenCalled();
        expect(mocks.api.kernel.get).not.toHaveBeenCalled();
    });

    it('developer replay previews effects without reading or modifying accounts', async () => {
        Object.assign(window.location, {
            pathname: '/onboarding',
            search: '?mode=developer',
            href: 'https://fixture.invalid/onboarding?mode=developer',
        });
        auth();
        await vi.waitFor(() => expect(named(auth(), 'OnboardingGate')).toBeDefined());
        const active = named(auth(), 'OnboardingGate')!;
        expect(active.props.replay).toBe(true);
        const wizard = gate(active);
        const additional = wizard.props.additionalSteps as {
            content: ReactElement<{ replay: boolean }>;
        }[];
        expect(additional[0].content.props.replay).toBe(true);
        expect(mocks.setAppearancePreview).toHaveBeenCalledWith({});
        expect(await (wizard.props.onAccept as () => Promise<unknown>)()).toEqual({
            success: true,
        });
        expect(
            await (
                wizard.props.submitPassword as (
                    oldPassword: string,
                    newPassword: string,
                ) => Promise<unknown>
            )('fixture-old', 'fixture-new'),
        ).toEqual({ success: true });
        expect(mocks.api.kernel.catalog).not.toHaveBeenCalled();
        expect(mocks.api.agreements.recordConsent).not.toHaveBeenCalled();
        expect(mocks.api.changePassword).not.toHaveBeenCalled();
        expect(mocks.api.processes.list).not.toHaveBeenCalled();
        expect(mocks.api.kernel.get).not.toHaveBeenCalled();
        expect(mocks.api.kernel.save).not.toHaveBeenCalled();
        expect(mocks.api.processes.load).not.toHaveBeenCalled();
    });

    it('restores setup/replay presentation when the gate unmounts', async () => {
        Object.assign(window.location, { pathname: '/onboarding', search: '?mode=developer' });
        auth();
        await vi.waitFor(() => expect(named(auth(), 'OnboardingGate')).toBeDefined());
        gate(named(auth(), 'OnboardingGate')!);
        expect(mocks.setAppearancePreview).toHaveBeenLastCalledWith({});
        gateHost.unmount();
        expect(mocks.setAppearancePreview).toHaveBeenLastCalledWith(null);
        gateHost = hookHost();
    });
});
