export function desktopHtml(showWindowSwitch: boolean): string {
    const windowSwitch = showWindowSwitch
        ? '<button id="switch-window" type="button" disabled>切换窗口 / Switch window</button>'
        : '';
    return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nowluma · QQ 桌面</title><link rel="stylesheet" href="./style.css"></head>
<body><header><a href="../">← 返回控制台 / Console</a><strong>QQ 桌面 / Desktop</strong><span id="status" role="status">正在连接 / Connecting…</span>${windowSwitch}<button id="fullscreen" type="button">全屏 / Full screen</button></header><main id="screen" aria-label="QQ desktop"></main><p id="error" role="alert" hidden></p><script type="module" src="./client.js"></script></body></html>`;
}

export const DESKTOP_STYLE = `:root{color-scheme:dark;font-family:system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;background:#17141d;color:#eee;height:100dvh;display:flex;flex-direction:column}header{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;padding:.7rem 1rem;background:#292333}a{color:#d8b6fa}button{font:inherit;background:#59466e;border:1px solid #9376b1;border-radius:.5rem;color:white;padding:.4rem .7rem;cursor:pointer}button:disabled{opacity:.5;cursor:default}button:focus-visible,a:focus-visible{outline:3px solid #d8b6fa;outline-offset:3px}#screen{flex:1;min-height:0;overflow:hidden}#error{padding:1rem;margin:0;color:#ffb6bd}#status{margin-left:auto}`;

export const DESKTOP_CLIENT = `import RFB from './vendor/core/rfb.js';
const status = document.getElementById('status');
const error = document.getElementById('error');
const windowSwitch = document.getElementById('switch-window');
const url = new URL('./socket', location.href);
url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const rfb = new RFB(document.getElementById('screen'), url.href);
rfb.scaleViewport = true;
rfb.resizeSession = true;
let connected = false;
function notice(message) { error.hidden = false; error.textContent = message; }
function failed(message) {
    connected = false;
    notice(message);
    status.textContent = '已断开 / Disconnected';
    if (windowSwitch) windowSwitch.disabled = true;
}
rfb.addEventListener('connect', () => {
    connected = true;
    status.textContent = '已连接 / Connected';
    if (windowSwitch) windowSwitch.disabled = false;
});
rfb.addEventListener('disconnect', () => failed('桌面已断开。会话过期时，请返回控制台重新登录后打开。 / Sign in again if your session expired.'));
rfb.addEventListener('credentialsrequired', () => { rfb.disconnect(); failed('桌面认证异常，请查看服务器日志。 / Desktop authentication failed.'); });
rfb.addEventListener('securityfailure', () => failed('桌面认证失败，请返回控制台。 / Desktop authentication failed.'));
windowSwitch?.addEventListener('click', async () => {
    windowSwitch.disabled = true;
    error.hidden = true;
    try {
        const result = await fetch('./switch-window', { method: 'POST' });
        if (!result.ok && connected) notice('切换窗口失败 / Could not switch windows.');
    } catch {
        if (connected) notice('切换窗口失败 / Could not switch windows.');
    } finally {
        windowSwitch.disabled = !connected;
    }
});
document.getElementById('fullscreen').addEventListener('click', () => document.documentElement.requestFullscreen().catch(() => notice('浏览器不允许全屏 / Full screen unavailable.')));
window.addEventListener('pagehide', () => rfb.disconnect(), { once: true });`;
