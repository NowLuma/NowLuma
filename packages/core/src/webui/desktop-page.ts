export function desktopHtml(showWindowSwitch: boolean): string {
    const windowSwitch = showWindowSwitch
        ? '<button id="switch-window" type="button" disabled>切换窗口</button>'
        : '';
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NowLuma · QQ 桌面</title><link rel="stylesheet" href="./style.css"></head>
<body><header>
<a href="../processes" id="back">返回控制台</a><strong id="title">QQ 桌面</strong>
<span id="status" role="status">正在连接…</span>${windowSwitch}
<button id="fullscreen" type="button">全屏</button></header>
<main id="screen" aria-label="QQ desktop"></main><p id="error" role="alert" hidden></p>
<script type="module" src="./client.js"></script></body></html>`;
}

export const DESKTOP_STYLE = `
:root { color-scheme:dark; font:14px/1.5 system-ui,sans-serif }
* { box-sizing:border-box }
body { margin:0; background:#161616; color:#eee; height:100dvh; display:flex; flex-direction:column }
header { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; padding:6px 12px; background:#222; border-bottom:1px solid #ffffff1f }
a,button { font:inherit; color:inherit; cursor:pointer; padding:0 12px; min-height:44px; display:inline-flex; align-items:center; border-radius:24px; text-decoration:none; transition:background-color .15s }
button { background:#ffffff0e; border:1px solid #ffffff21; box-shadow:inset 0 1px 0 #ffffff16 }
button:enabled:hover,a:hover { background-color:#ffffff20 }
button:disabled { opacity:.5; cursor:default }
:focus-visible { outline:2px solid currentColor; outline-offset:2px }
#screen { flex:1; min-height:0; overflow:hidden }
#error { padding:8px 16px; margin:0; color:#ffb6bd }
#status { margin-left:auto; color:#bfbfbf; font-size:12px; padding:0 6px }
@media(max-width:640px) { header { padding:4px 6px; gap:4px } strong { display:none } button,a { padding:0 8px; font-size:13px } }
@media(prefers-reduced-motion:reduce) { button,a { transition:none } }`;

export const DESKTOP_CLIENT = `import RFB from './vendor/core/rfb.js';
const byId = id => document.getElementById(id);
let english = /^en/i.test(navigator.language);
try {
    const preference = localStorage.getItem('nowluma_ui_language');
    if (preference) english = preference === 'en';
} catch { /* Browser language remains available without storage. */ }
const t = (zh, en) => english ? en : zh;
const status = byId('status');
const error = byId('error');
const windowSwitch = byId('switch-window');
const fullscreen = byId('fullscreen');
document.documentElement.lang = t('zh-CN', 'en');
byId('title').textContent = t('QQ 桌面', 'QQ desktop');
document.title = 'NowLuma · ' + byId('title').textContent;
byId('back').textContent = t('返回控制台', 'Console');
status.textContent = t('正在连接…', 'Connecting…');
if (windowSwitch) windowSwitch.textContent = t('切换窗口', 'Switch window');
fullscreen.textContent = t('全屏', 'Full screen');
const url = new URL('./socket', location.href);
url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const rfb = new RFB(byId('screen'), url.href);
rfb.scaleViewport = true;
rfb.resizeSession = true;
let connected = false;
function notice(message) { error.hidden = false; error.textContent = message; }
function failed(message) {
    connected = false;
    notice(message);
    status.textContent = t('已断开', 'Disconnected');
    if (windowSwitch) windowSwitch.disabled = true;
}
async function switchTo(id) {
    windowSwitch.disabled = true;
    error.hidden = true;
    status.textContent = t('正在切换…', 'Switching…');
    try {
        const response = await fetch('./switch-window' + (id ? '?instance=' + id : ''), { method: 'POST' });
        if (!response.ok && connected) notice(t('窗口暂时不可用', 'Window unavailable'));
    } catch {
        if (connected) notice(t('切换窗口失败', 'Could not switch windows'));
    } finally {
        if (connected) status.textContent = t('已连接', 'Connected');
        windowSwitch.disabled = !connected;
    }
}
rfb.addEventListener('connect', () => {
    connected = true;
    status.textContent = t('已连接', 'Connected');
    if (!windowSwitch) return;
    windowSwitch.disabled = false;
    const id = /^#qq=([1-9][0-9]*)$/.exec(location.hash)?.[1];
    if (id) void switchTo(id);
});
rfb.addEventListener('disconnect', () => failed(t('桌面已断开，请从控制台重新打开。', 'Disconnected. Reopen the desktop from the console.')));
rfb.addEventListener('credentialsrequired', () => { rfb.disconnect(); failed(t('桌面认证失败', 'Desktop authentication failed')); });
rfb.addEventListener('securityfailure', () => failed(t('桌面认证失败', 'Desktop authentication failed')));
windowSwitch?.addEventListener('click', () => switchTo());
fullscreen.addEventListener('click', async () => {
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch { notice(t('当前浏览器不支持全屏', 'Full screen unavailable')); }
});
document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? t('退出全屏', 'Exit full screen') : t('全屏', 'Full screen');
});
window.addEventListener('pagehide', () => rfb.disconnect(), { once: true });`;
