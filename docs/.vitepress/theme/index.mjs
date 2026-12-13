import { h } from 'vue';
import DefaultTheme from 'vitepress/theme';
import TutorialSimulator from './TutorialSimulator.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp() {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      document.documentElement.classList.toggle('dark', media.matches);
      for (const source of document.querySelectorAll('picture source[data-theme-srcset]')) {
        if (media.matches) source.srcset = source.dataset.themeSrcset;
        else source.removeAttribute('srcset');
      }
    };
    media.addEventListener('change', update);
    const content = document.querySelector('#VPContent') ?? document.documentElement;
    const observer = new MutationObserver(update);
    observer.observe(content, { childList: true, subtree: true });
    update();
  },
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      // Keep the simulator outside the narrow prose and outline columns.
      'doc-top': () => h(TutorialSimulator),
    }),
};
