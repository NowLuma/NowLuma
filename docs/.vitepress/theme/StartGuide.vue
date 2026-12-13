<script setup>
import { computed, nextTick, ref } from 'vue';
import { withBase } from 'vitepress';

const props = defineProps({ lang: { type: String, required: true } });
const en = props.lang === 'en';
const t = (zh, english) => (en ? english : zh);
const chapter = (id, anchor = '') =>
  withBase(`/${props.lang}/${id}.html${anchor ? `#${encodeURIComponent(anchor)}` : ''}`);
const lesson = (id) => withBase(`/demo/?tutorial=${id}&lang=${props.lang}`);
const path = ref([]);
const heading = ref(null);

// Terminal options are ordinary links, so they support opening in a new tab.
const questions = {
  start: {
    title: t('你想先做什么？', 'Where would you like to start?'),
    options: [
      {
        label: t('安装 NowLuma', 'Install NowLuma'),
        note: t('帮我选安装方式', 'Choose a setup for my device'),
        next: 'install',
      },
      {
        label: t('我已经装好了', 'I’ve installed it'),
        note: t('登录、接入 QQ 或连接机器人', 'Sign in, connect QQ or add a bot'),
        next: 'setup',
      },
      {
        label: t('先试用一下', 'Try it first'),
        note: t('用示例账号体验控制台', 'Explore with sample accounts'),
        next: 'try',
      },
      {
        label: t('解决使用中的问题', 'Fix a problem'),
        note: t('找回密码、排查连接或更新', 'Recover access, troubleshoot or update'),
        next: 'help',
      },
    ],
  },
  install: {
    title: t('你打算在哪台设备上运行？', 'Where will NowLuma run?'),
    options: [
      {
        label: t('Linux 服务器或 NAS', 'Linux server or NAS'),
        note: t(
          'x86-64 · 终端安装 Docker 版，自带 QQ 桌面',
          'x86-64 · Docker with a built-in QQ desktop',
        ),
        href: chapter('install-docker', t('安装向导', 'installer')),
      },
      {
        label: t('Windows 电脑', 'Windows PC'),
        note: t('x64 · 双击启动器，在本机运行', 'x64 · Open the Windows launcher'),
        href: chapter('install-native', 'windows'),
      },
      {
        label: t('Linux 桌面电脑', 'Linux desktop'),
        note: t('x86-64 · 使用本机已安装的 QQ', 'x86-64 · Use your existing QQ desktop app'),
        href: chapter('install-native', 'linux-lite'),
      },
      {
        label: t('我想从源码运行', 'Run from source'),
        note: t('准备 Node.js 和 pnpm', 'Set up Node.js and pnpm'),
        href: chapter('install-native', t('源码运行', 'running-from-source')),
      },
    ],
  },
  setup: {
    title: t('你现在到哪一步了？', 'What’s next for you?'),
    options: [
      {
        label: t('第一次打开控制台', 'First sign-in'),
        note: t('找访问密码，完成首次设置', 'Find your password and finish setup'),
        href: chapter('first-run', t('登录', 'login')),
      },
      {
        label: t('接入第一个 QQ', 'Connect my first QQ'),
        note: t('登录 QQ，选择账号并加载', 'Sign in to QQ and select your account'),
        href: chapter('qq-connection'),
      },
      {
        label: t('再开一个 QQ', 'Add another QQ'),
        note: t('登录第二个账号，分别管理窗口', 'Sign in and manage the windows separately'),
        href: chapter('multi-qq'),
      },
      {
        label: t('QQ 已在线，接下来连机器人', 'QQ is online. Connect a bot'),
        note: t('设置 HTTP 或 WebSocket', 'Configure HTTP or WebSocket'),
        href: chapter('onebot-config', t('四个连接页签', 'four-transports')),
      },
    ],
  },
  try: {
    title: t('想试试哪项操作？', 'What would you like to try?'),
    options: [
      { label: t('逛逛工作台', 'Explore the dashboard'), href: lesson('overview') },
      { label: t('走一遍首次设置', 'Try first-time setup'), href: lesson('first-run') },
      { label: t('同时登录两个 QQ', 'Run two QQ accounts'), href: lesson('multi-qq') },
      { label: t('试发一条消息', 'Send a sample message'), href: lesson('debug') },
    ],
  },
  help: {
    title: t('哪一步遇到了问题？', 'What do you need help with?'),
    options: [
      {
        label: t('打不开控制台', 'The console won’t open'),
        href: chapter('troubleshooting', t('登录与控制台', 'login-and-console')),
      },
      {
        label: t('忘记密码或丢失验证码', 'Password or 2FA recovery'),
        href: chapter('first-run', t('忘记密码或丢失-2fa', 'forgot-password-or-lost-2fa')),
      },
      {
        label: t('QQ 连接不上', 'QQ won’t connect'),
        href: chapter('troubleshooting', t('qq-会话与账号内核', 'qq-sessions-and-account-kernel')),
      },
      {
        label: t('机器人没回复', 'My bot isn’t responding'),
        href: chapter('troubleshooting', t('机器人连接', 'bot-connections')),
      },
      {
        label: t('从其他设备访问', 'Access from another device'),
        href: chapter('access-network', t('三种入口', 'three-entry-modes')),
      },
      {
        label: t('备份和更新', 'Back up and update'),
        href: chapter('data-backup', t('升级', 'upgrade')),
      },
    ],
  },
};
const current = computed(() => questions[path.value.at(-1)?.next ?? 'start']);
async function select(option) {
  if (option) path.value.push(option);
  else path.value.pop();
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  heading.value?.scrollIntoView({ block: 'nearest' });
}
</script>

<template>
  <section class="start-guide" aria-labelledby="question" data-start-guide>
    <div class="start-nav">
      <button v-if="path.length" type="button" @click="select()">
        <span aria-hidden="true">←</span> {{ t('上一步', 'Back') }}
      </button>
      <span v-else>{{ t('选择起点', 'Find your guide') }}</span>
      <span>{{ path.length + 1 }} / 2</span>
    </div>
    <h2 id="question" ref="heading" tabindex="-1">{{ current.title }}</h2>
    <div :key="current.title" class="start-answers">
      <component
        :is="option.href ? 'a' : 'button'"
        v-for="option in current.options"
        :key="option.label"
        :type="option.href ? undefined : 'button'"
        :href="option.href"
        :target="option.href?.includes('/demo/') ? '_self' : undefined"
        @click="option.next && select(option)"
      >
        <span
          ><strong>{{ option.label }}</strong
          ><small v-if="option.note">{{ option.note }}</small></span
        >
        <span aria-hidden="true">{{ option.next ? '›' : '→' }}</span>
      </component>
    </div>
    <noscript
      ><a :href="chapter('install-docker')">Linux Docker</a> ·
      <a :href="chapter('install-native')">Windows / Linux Lite</a></noscript
    >
  </section>
</template>

<style scoped>
.start-guide {
  margin: 22px 0 28px;
  padding: clamp(14px, 3vw, 24px);
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 18px;
  scroll-margin-top: calc(var(--vp-nav-height) + 62px);
}
.start-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 24px;
  font-variant-numeric: tabular-nums;
}
.start-nav button {
  padding: 10px 8px;
  margin: -10px -8px;
}
.start-nav button:hover {
  color: var(--vp-c-text-1);
}
.start-guide h2 {
  padding: 0;
  margin: 8px 0 20px;
  font-size: clamp(20px, 3vw, 24px);
  border: 0;
  outline: none;
}
.start-answers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 218px), 1fr));
  gap: 10px;
}
.start-answers :is(a, button) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 15px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  font-size: 15px;
  line-height: 1.45;
  text-align: left;
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition:
    border-color 180ms,
    box-shadow 180ms;
}
.start-answers small {
  display: block;
  color: var(--vp-c-text-2);
  margin-top: 4px;
  font-size: 13px;
}
.start-answers [aria-hidden] {
  font-size: 20px;
  color: var(--vp-c-text-2);
}
.start-answers :is(a, button):hover {
  border-color: var(--vp-c-text-2);
  box-shadow: 0 3px 14px #00000009;
}
.start-guide :is(a, button):focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: no-preference) {
  .start-answers {
    animation: appear 200ms ease-out;
  }
  @keyframes appear {
    from {
      opacity: 0.4;
      transform: translateY(3px);
    }
  }
}
</style>
