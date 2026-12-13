import '../index.css';
import { installDemoIsolation } from './isolation';
import { parseTutorialOptions } from './tutorial-options';
import { TUTORIAL_LESSONS, tutorialText } from './tutorial-lessons';
import { initialLanguage, LocaleProvider, translator, type Language } from '@/i18n';
import { APP_NAME } from '@/types';

const options = parseTutorialOptions(window.location.search);
const isolation = installDemoIsolation(options);
const lesson = options.tutorial ? TUTORIAL_LESSONS[options.tutorial] : undefined;
const browserTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
document.documentElement.classList.toggle('dark', browserTheme === 'dark');
document.documentElement.classList.toggle('light', browserTheme === 'light');
document.documentElement.setAttribute('data-theme', browserTheme);
document.documentElement.style.colorScheme = browserTheme;
const language = lesson ? options.lang : initialLanguage(window);
const title = (lang: Language) =>
    `${lesson ? tutorialText(lesson.title, lang) : translator(lang)('控制台示例', 'Console example')} · ${APP_NAME}`;
document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
document.title = title(language);

const root = document.getElementById('root')!;

void (async () => {
    const { DemoApi } = await import('./api');
    const api = new DemoApi(lesson ? language : undefined, lesson?.id === 'install-native');
    isolation.attach(api);

    if (lesson) {
        const token = api.resetTutorial(lesson.baseline);

        if (token) {
            isolation.local.setItem('nowluma_token', token);
        }

        window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${window.location.search}#${lesson.steps[0].route}`,
        );
    }

    const [{ createRoot }, { DemoApp }, { prepareTargetAppearance }, { appRouter }] =
        await Promise.all([
            import('react-dom/client'),
            import('./DemoApp'),
            import('@/appearance/runtime'),
            import('@/router'),
        ]);
    await prepareTargetAppearance();
    isolation.setNavigate((route) => appRouter.history.push(route));
    createRoot(root).render(
        <LocaleProvider initial={language} fixed={lesson ? language : undefined} title={title}>
            <DemoApp api={api} options={options} />
        </LocaleProvider>,
    );
})().catch((error: unknown) => {
    console.error(`[${APP_NAME} DEMO] Startup failed`, error);
    root.textContent = translator(language)(
        '示例控制台加载失败。请刷新页面重试。',
        'The sample console could not load. Refresh the page to try again.',
    );
});
