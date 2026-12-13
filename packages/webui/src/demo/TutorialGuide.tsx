import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Crosshair, RotateCcw, X } from 'lucide-react';
import { translator } from '@/i18n';
import type { DemoApi } from './api';
import { findTutorialTarget, readTutorialSurface } from './tutorial-dom';
import { tutorialStepComplete, tutorialText, type TutorialLesson } from './tutorial-lessons';
import type { TutorialLanguage } from './tutorial-options';
import { TUTORIAL_SECTION_ANCHORS, type TutorialSectionRequest } from './tutorial-sections';

// Limit automatic scrolling to the console. Keep the page and its guide in view.
const scrollOptions = { inline: 'nearest', container: 'nearest' } as const;

interface GuideProps {
    api: DemoApi;
    lesson: TutorialLesson;
    language: TutorialLanguage;
    open: boolean;
    onNavigate: (route: string) => void;
    onClose: () => void;
    onRestart: () => void;
}

export function TutorialGuide({
    api,
    lesson,
    language,
    open,
    onNavigate,
    onClose,
    onRestart,
}: GuideProps) {
    const [index, setIndex] = useState(0);
    const [verified, setVerified] = useState(false);
    const [targetPresent, setTargetPresent] = useState(false);
    // Progress is linear. Back lets users review an earlier step without repeating a write.
    const [completed, setCompleted] = useState(0);
    const total = lesson.steps.length;
    const complete = index === total;
    const step = lesson.steps[Math.min(index, total - 1)];
    const reading = step.proof === 'reading';
    const reviewing = index < completed;
    const target = useRef<HTMLElement | null>(null);
    const message = useRef<HTMLElement | null>(null);
    const focusNewStep = useRef(false);
    const revision = useSyncExternalStore(
        api.subscribe,
        () => api.tutorialRevision,
        () => api.tutorialRevision,
    );
    const t = translator(language);
    const section = TUTORIAL_SECTION_ANCHORS[lesson.id][step.id];
    const embedded = typeof window !== 'undefined' && window.parent !== window;
    const previousLabel = t('上一步', 'Previous step');
    const locateLabel = targetPresent ? t('定位', 'Locate') : t('回到这一步', 'Return to step');
    const closeLabel = t('收起引导', 'Hide guide');
    const canContinue = reading || verified || reviewing;
    const canLocate =
        !reading &&
        !reviewing &&
        (!verified || (targetPresent && step.proof !== 'console' && step.proof !== 'logs'));

    useEffect(() => {
        if (!open || complete) {
            return;
        }

        const snapshot = api.tutorialSnapshot;
        let frame = 0;

        const inspect = () => {
            frame = 0;
            const surface = readTutorialSurface();
            const second = snapshot.secondPid;
            const selectSecond =
                step.proof === 'second-selected' ||
                (step.proof === 'second-connected' && surface.selectedPid !== second);
            const nextTarget = reading
                ? null
                : findTutorialTarget(
                      selectSecond && second
                          ? { selector: `button[data-process-pid="${second}"]` }
                          : step.target,
                  );

            if (target.current !== nextTarget) {
                target.current?.removeAttribute('data-tutorial-focus');
                target.current = nextTarget;

                // A full workspace outline gives no guidance and obscures the actual controls.
                if (
                    nextTarget &&
                    !nextTarget.matches(
                        'main, [data-settings-tab], [data-tutorial-control="log-workspace"]',
                    )
                ) {
                    nextTarget.setAttribute('data-tutorial-focus', step.id);
                    nextTarget.scrollIntoView({ ...scrollOptions, block: 'nearest' });
                }
            }

            setTargetPresent(!!nextTarget);
            setVerified(tutorialStepComplete(step.proof, snapshot, surface));
        };

        const schedule = () => {
            if (!frame) {
                frame = requestAnimationFrame(inspect);
            }
        };

        const observer = new MutationObserver(schedule);
        const root = document.querySelector('.demo-console') ?? document.body;
        observer.observe(root, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: [
                'aria-selected',
                'aria-checked',
                'aria-pressed',
                'hidden',
                'disabled',
                'value',
                'data-process-pid',
            ],
        });
        root.addEventListener('input', schedule, true);
        root.addEventListener('change', schedule, true);
        inspect();

        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
            root.removeEventListener('input', schedule, true);
            root.removeEventListener('change', schedule, true);
            target.current?.removeAttribute('data-tutorial-focus');
            target.current = null;
        };
    }, [api, step, open, reading, complete, revision]);

    useEffect(() => {
        if (!open || !focusNewStep.current) {
            return;
        }

        focusNewStep.current = false;
        message.current?.focus({ preventScroll: true });
    }, [index, open]);

    if (!open) {
        return null;
    }

    function selectStep(next: number) {
        focusNewStep.current = true;
        setVerified(false);
        setIndex(next);
        const route = lesson.steps[next]?.route;

        if (route && route !== step.route) {
            onNavigate(route);
        }
    }

    function continueStep() {
        if (
            !reading &&
            !reviewing &&
            !tutorialStepComplete(step.proof, api.tutorialSnapshot, readTutorialSurface())
        ) {
            setVerified(false);
            return;
        }

        setCompleted(Math.max(index + 1, completed));
        selectStep(index + 1);
    }

    function locateControl() {
        const element = target.current;

        if (!element?.isConnected) {
            onNavigate(step.route);
            return;
        }

        element.scrollIntoView({ ...scrollOptions, block: 'center' });
        const selector =
            'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]';

        if (element.matches(selector)) {
            element.focus({ preventScroll: true });
        }
    }

    function readSection() {
        const request: TutorialSectionRequest = {
            type: 'nowluma-tutorial-section',
            tutorial: lesson.id,
            step: step.id,
            lang: language,
        };
        window.parent.postMessage(request, window.location.origin);
    }

    return (
        <aside
            id="demo-guide"
            className="demo-tutorial-guide ui-glass-raised"
            aria-label={t('本章引导', 'Chapter guide')}
            data-tutorial-lesson={lesson.id}
            data-tutorial-step={complete ? 'complete' : step.id}
            data-tutorial-verified={canContinue ? 'true' : 'false'}
            data-tutorial-section={section?.[language]}
        >
            <div className="demo-tutorial-meter">
                <span>
                    <span className="sr-only">{t('步骤', 'Step')} </span>
                    <strong>{Math.min(index + 1, total)}</strong> / {total}
                </span>
                <progress
                    value={completed}
                    max={total}
                    aria-label={t('已完成步骤', 'Completed steps')}
                />
            </div>
            <section
                ref={message}
                className="demo-tutorial-message"
                aria-labelledby="tutorial-objective"
                aria-describedby={complete ? undefined : 'tutorial-hint'}
                data-tutorial-complete={complete ? 'true' : undefined}
                role={complete ? 'status' : undefined}
                tabIndex={-1}
            >
                <h2 id="tutorial-objective">
                    {complete
                        ? t('本章已完成', 'Chapter complete')
                        : tutorialText(step.title, language)}
                </h2>
                <p id="tutorial-hint">
                    {complete
                        ? t(
                              '收起引导后，可以继续使用当前账号。',
                              'Hide the guide to keep exploring with this account.',
                          )
                        : tutorialText(step.hint, language)}
                </p>
            </section>
            <div className="demo-tutorial-actions">
                {index > 0 && (
                    <button
                        type="button"
                        className="demo-button demo-icon-button"
                        onClick={() => selectStep(index - 1)}
                        aria-label={previousLabel}
                        title={previousLabel}
                    >
                        <ArrowLeft aria-hidden="true" />
                    </button>
                )}
                {complete ? (
                    <>
                        <button type="button" className="demo-button" onClick={onRestart}>
                            <RotateCcw aria-hidden="true" />
                            {t('重新开始', 'Restart')}
                        </button>
                        <button
                            type="button"
                            className="demo-button demo-primary-button"
                            onClick={onClose}
                        >
                            {t('自由探索', 'Explore')}
                        </button>
                    </>
                ) : (
                    <>
                        {section && embedded && (
                            <button
                                type="button"
                                className="demo-button"
                                data-tutorial-read-section="true"
                                onClick={readSection}
                            >
                                <BookOpen aria-hidden="true" />
                                {t('查看图文', 'Read guide')}
                            </button>
                        )}
                        {canLocate && (
                            <button
                                type="button"
                                className="demo-button demo-tutorial-tool"
                                onClick={locateControl}
                                title={locateLabel}
                            >
                                <Crosshair aria-hidden="true" />
                                {locateLabel}
                            </button>
                        )}
                        {!reading && (
                            <span
                                id="tutorial-proof"
                                className="sr-only"
                                role="status"
                                data-tutorial-proof={step.proof}
                            >
                                {canContinue
                                    ? t('可以进入下一步', 'Ready for the next step')
                                    : tutorialText(step.hint, language)}
                            </span>
                        )}
                        <button
                            type="button"
                            className="demo-button demo-primary-button"
                            disabled={!canContinue}
                            data-tutorial-continue="true"
                            aria-describedby={reading ? 'tutorial-hint' : 'tutorial-proof'}
                            onClick={continueStep}
                        >
                            {index === total - 1 ? t('完成', 'Finish') : t('下一步', 'Next')}
                            {verified && !reading ? (
                                <Check aria-hidden="true" />
                            ) : (
                                <ArrowRight aria-hidden="true" />
                            )}
                        </button>
                        {embedded && (
                            <button
                                type="button"
                                className="demo-button demo-icon-button"
                                onClick={onClose}
                                aria-label={closeLabel}
                                title={closeLabel}
                            >
                                <X aria-hidden="true" />
                            </button>
                        )}
                    </>
                )}
            </div>
        </aside>
    );
}
