import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { checkUnselectedKernel } from './kernel-gate.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const image = process.argv[2] ?? 'nowluma:ci';
const name = `nowluma-smoke-${process.pid}`;
const volumes = ['config', 'data', 'logs', 'home'].map((part) => `${name}-${part}`);
const password = `Aa!${randomBytes(24).toString('base64url')}`;
const base = 'http://127.0.0.1:19099';
const primaryHome = '/home/nowluma';
const extraProfiles = '/home/nowluma/qq-instances';
const extraHome = `${extraProfiles}/2`;
const markers = [
  `${primaryHome}/.config/QQ/ci-marker`,
  `${primaryHome}/.local/share/ci-marker`,
  `${extraHome}/.config/QQ/ci-marker`,
  `${extraHome}/.local/share/ci-marker`,
];
let token;
let desktopCookie = '';
function docker(...args) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    timeout: 180_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}
function start() {
  docker(
    'run',
    '-d',
    '--name',
    name,
    '--hostname',
    'nowluma',
    '--cap-add=SYS_PTRACE',
    '--shm-size=1g',
    '-p',
    '127.0.0.1:19099:5099',
    '-e',
    `NOWLUMA_WEBUI_BOOTSTRAP_PASSWORD=${password}`,
    '-e',
    'NOWLUMA_ACCEPT_EULA=1',
    '-e',
    'NOWLUMA_ACCEPT_PRIVACY=1',
    '--mount',
    `type=volume,source=${volumes[0]},target=/app/config`,
    '--mount',
    `type=volume,source=${volumes[1]},target=/app/data`,
    '--mount',
    `type=volume,source=${volumes[2]},target=/app/logs`,
    '--mount',
    `type=volume,source=${volumes[3]},target=/home/nowluma`,
    image,
  );
}
function stop() {
  docker('stop', '-t', '35', name);
  assert.equal(
    Number(docker('inspect', '--format', '{{.State.ExitCode}}', name)),
    0,
    'container shutdown must finish gracefully',
  );
}
async function waitHealthy() {
  for (let attempt = 0; attempt < 180; attempt++) {
    const state = JSON.parse(docker('inspect', name))[0].State;
    if (state.Health?.Status === 'healthy') return;
    if (state.Status !== 'running') throw new Error(`container ${state.Status}`);
    await delay(1000);
  }
  throw new Error('container did not become healthy');
}
async function api(route, body) {
  const response = await fetch(`${base}${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Nowluma-Token': token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.ok, true, `HTTP ${response.status} on ${route}`);
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith('nowluma_desktop_session='));
  if (cookie) desktopCookie = cookie.split(';', 1)[0];
  return response.json();
}
async function login() {
  const result = await api('/api/login', { password });
  assert.equal(result.success, true);
  assert.equal(typeof result.token, 'string');
  token = result.token;
}
async function launchQq({ authenticated = true } = {}) {
  const response = await fetch(`${base}/api/processes/launch`, {
    method: 'POST',
    headers: authenticated ? { 'X-Nowluma-Token': token } : {},
    signal: AbortSignal.timeout(30_000),
  });
  return { status: response.status, body: await response.json() };
}
async function processes() {
  const { list } = await api('/api/processes');
  assert.ok(Array.isArray(list), 'process list must be an array');
  return list;
}
/** QQ inherits the container's trace capability; inspect only profile fields from container root. */
function readEnvironment(pid) {
  const selected = docker(
    'exec',
    '--user',
    '0:0',
    name,
    'sh',
    '-c',
    String.raw`tr '\000' '\n' < "/proc/$1/environ" | grep -E '^(HOME|XDG_CONFIG_HOME|DISPLAY|DBUS_SESSION_BUS_ADDRESS)='`,
    'sh',
    String(pid),
  );
  return Object.fromEntries(
    selected.split('\n').map((entry) => {
      const separator = entry.indexOf('=');
      return [entry.slice(0, separator), entry.slice(separator + 1)];
    }),
  );
}
async function waitForProfiles(description, accept, attempts = 90) {
  let profiles = [];
  let lastError = '';
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      profiles = (await processes()).map((process) => ({
        pid: process.pid,
        environment: readEnvironment(process.pid),
      }));
      if (accept(profiles)) return profiles;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await delay(1000);
  }
  const observed = profiles
    .map(({ pid, environment }) => `${pid}@${environment.HOME ?? 'unknown'}`)
    .join(', ');
  throw new Error(
    `${description}: ${observed || 'no processes'}${lastError ? ` (${lastError})` : ''}`,
  );
}
// EWMH keeps managed top-level clients in _NET_CLIENT_LIST; _NET_WM_PID on each
// client window names the QQ browser process that owns it.
const x11WindowScript = String.raw`
const { execFileSync } = require('node:child_process');
const output = (command, args) => execFileSync(command, args, { encoding: 'utf8' });
const clientList = output('xprop', ['-root', '-notype', '_NET_CLIENT_LIST']);
const active = output('xprop', ['-root', '-notype', '_NET_ACTIVE_WINDOW'])
  .match(/0x[0-9a-f]+/i)?.[0];
const windows = [];
for (const [id] of clientList.matchAll(/0x[0-9a-f]+/gi)) {
  let pid = null;
  let mapped = false;
  try {
    const property = output('xprop', ['-id', id, '-notype', '_NET_WM_PID']);
    const match = property.match(/=\s*(\d+)/);
    if (match) pid = Number(match[1]);
  } catch {}
  try {
    mapped = /Map State:\s*IsViewable/.test(output('xwininfo', ['-id', id]));
  } catch {}
  windows.push({ id, pid, mapped, focused: id === active });
}
process.stdout.write(JSON.stringify(windows));
`;
function inspectWindows() {
  return JSON.parse(docker('exec', '--user', '1000:1000', name, 'node', '-e', x11WindowScript));
}
async function waitForProcessExit(pid, attempts = 60) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const state = docker(
      'exec',
      '--user',
      '1000:1000',
      name,
      'sh',
      '-c',
      `if [ -e /proc/${pid} ]; then echo present; else echo absent; fi`,
    );
    if (state === 'absent') return;
    await delay(500);
  }
  throw new Error(`the extra QQ pid ${pid} is still present`);
}
async function waitForMappedWindows(pids, attempts = 90) {
  let windows = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    windows = inspectWindows();
    if (
      pids.every((pid) => windows.some((window) => window.pid === pid && window.mapped === true))
    ) {
      return windows;
    }
    await delay(1000);
  }
  const observed = windows
    .map(({ id, pid, mapped }) => `${id}:${pid ?? 'no-pid'}:${mapped ? 'mapped' : 'unmapped'}`)
    .join(', ');
  throw new Error(`missing mapped X11 windows for ${pids.join(', ')}: ${observed || 'none'}`);
}
function assertProfile(profile, home) {
  assert.equal(profile.environment.HOME, home, `HOME of QQ pid ${profile.pid}`);
  assert.equal(
    profile.environment.XDG_CONFIG_HOME,
    `${home}/.config`,
    `XDG_CONFIG_HOME of QQ pid ${profile.pid}`,
  );
  assert.equal(profile.environment.DISPLAY, ':99', `DISPLAY of QQ pid ${profile.pid}`);
}
async function waitForPair(primaryPid, extraPid) {
  const profiles = await waitForProfiles(
    'the primary and extra QQ did not appear together',
    (candidates) =>
      candidates.length === 2 &&
      candidates.some((profile) => profile.pid === primaryPid) &&
      candidates.some((profile) => profile.pid === extraPid),
  );
  const primary = profiles.find((profile) => profile.pid === primaryPid);
  const extra = profiles.find((profile) => profile.pid === extraPid);
  assertProfile(primary, primaryHome);
  assertProfile(extra, extraHome);
  assert.notEqual(primary.environment.HOME, extra.environment.HOME);
  assert.ok(primary.environment.DBUS_SESSION_BUS_ADDRESS);
  assert.equal(
    primary.environment.DBUS_SESSION_BUS_ADDRESS,
    extra.environment.DBUS_SESSION_BUS_ADDRESS,
    'the extra QQ must share the primary session bus',
  );
  await waitForMappedWindows([primaryPid, extraPid]);
  return { primary, extra };
}
function checkMarkers() {
  for (const marker of markers) {
    assert.equal(docker('exec', name, 'cat', marker), 'saved', `persisted ${marker}`);
  }
}
function writeMarkers() {
  docker(
    'exec',
    '--user',
    '1000:1000',
    name,
    'sh',
    '-c',
    [
      `mkdir -p ${primaryHome}/.local/share ${extraHome}/.local/share`,
      `printf saved > ${markers[0]}`,
      `printf saved > ${markers[1]}`,
      `printf saved > ${markers[2]}`,
      `printf saved > ${markers[3]}`,
    ].join('; '),
  );
  checkMarkers();
}
function checkFreshProfile(list) {
  assert.equal(list.length, 1, 'a fresh volume must start only the primary QQ');
  const [primary] = list;
  const environment = readEnvironment(primary.pid);
  assert.equal(environment.HOME, primaryHome);
  assert.equal(environment.XDG_CONFIG_HOME, `${primaryHome}/.config`);
  assert.equal(environment.DISPLAY, ':99');
  const extra = docker(
    'exec',
    '--user',
    '1000:1000',
    name,
    'sh',
    '-c',
    'for slot in 2 3 4; do if [ -d "/home/nowluma/qq-instances/$slot" ]; then echo "$slot"; fi; done',
  );
  assert.equal(extra, '', 'a fresh volume must not contain extra QQ profiles');
}
async function waitForRestoredProfiles() {
  const profiles = await waitForProfiles(
    'the primary and reopened extra QQ did not appear after restart',
    (candidates) =>
      candidates.length === 2 &&
      candidates.some((profile) => profile.environment.HOME === primaryHome) &&
      candidates.some((profile) => profile.environment.HOME === extraHome),
  );
  const primary = profiles.find((profile) => profile.environment.HOME === primaryHome);
  const extra = profiles.find((profile) => profile.environment.HOME === extraHome);
  assertProfile(primary, primaryHome);
  assertProfile(extra, extraHome);
  assert.notEqual(primary.pid, extra.pid);
  await waitForMappedWindows([primary.pid, extra.pid]);
}
async function exitExtraAndRelaunch(primaryPid, extraPid) {
  // This disposable container never signs in. Signal only the candidate extra
  // process; the primary QQ and the WebUI must stay untouched.
  docker('exec', '--user', '1000:1000', name, 'kill', '-TERM', String(extraPid));
  await waitForProfiles(
    'the extra QQ did not exit',
    (candidates) =>
      candidates.length === 1 &&
      candidates[0].pid === primaryPid &&
      candidates[0].environment.HOME === primaryHome,
    60,
  );
  await waitForProcessExit(extraPid);
  assert.equal(
    docker('inspect', '--format', '{{.State.Running}}', name),
    'true',
    'the container must keep running without the extra QQ',
  );
  assert.equal((await api('/api/system')).deployment.canLaunchQq, true);
  await waitForMappedWindows([primaryPid]);
  checkMarkers();

  const relaunched = await launchQq();
  assert.equal(relaunched.status, 202);
  assert.equal(typeof relaunched.body.pid, 'number');
  assert.notEqual(relaunched.body.pid, extraPid, 'a second launch must spawn a new QQ');
  await waitForPair(primaryPid, relaunched.body.pid);
  checkMarkers();
  return relaunched.body.pid;
}
async function checkLaunchLimit() {
  await waitForProfiles(
    'the two persisted QQ profiles were not running before the limit check',
    (candidates) =>
      candidates.length === 2 &&
      candidates.some((profile) => profile.environment.HOME === primaryHome) &&
      candidates.some((profile) => profile.environment.HOME === extraHome),
  );
  for (const slot of [3, 4]) {
    const response = await launchQq();
    assert.equal(response.status, 202, `HTTP ${response.status} launching slot ${slot}`);
    assert.equal(typeof response.body.pid, 'number');
    const pid = response.body.pid;
    const profiles = await waitForProfiles(
      `the extra QQ in slot ${slot} did not appear`,
      (candidates) =>
        candidates.length === slot &&
        candidates.some((profile) => profile.pid === pid) &&
        candidates.some((profile) => profile.environment.HOME === `${extraProfiles}/${slot}`),
    );
    assertProfile(
      profiles.find((profile) => profile.pid === pid),
      `${extraProfiles}/${slot}`,
    );
  }

  const profiles = await waitForProfiles(
    'four total QQ profiles did not stay running',
    (candidates) => candidates.length === 4,
  );
  assert.deepEqual(
    profiles.map((profile) => profile.environment.HOME).sort(),
    [primaryHome, extraHome, `${extraProfiles}/3`, `${extraProfiles}/4`].sort(),
  );
  for (const profile of profiles) {
    assert.equal(profile.environment.DISPLAY, ':99');
  }
  const pids = profiles.map(({ pid }) => pid);
  await waitForMappedWindows(pids);
  await checkWindowSwitch(pids);

  const rejected = await launchQq();
  assert.equal(rejected.status, 409);
  assert.equal(rejected.body.code, 'QQ_INSTANCE_LIMIT');
  assert.equal(typeof rejected.body.message, 'string');
  assert.ok(rejected.body.message.length > 0, 'the limit response must explain the refusal');
  assert.equal('pid' in rejected.body, false, 'a refused launch must not report a PID');
}
async function checkAuthenticatedDesktop(exercise) {
  assert.equal((await fetch(`${base}/desktop/`)).status, 401);
  assert.equal((await fetch(`${base}/desktop/?token=${token}`)).status, 401);
  const response = await fetch(`${base}/desktop/`, { headers: { Cookie: desktopCookie } });
  assert.equal(response.status, 200);
  assert.equal(
    (await fetch(`${base}/desktop/vendor/core/rfb.js`, { headers: { Cookie: desktopCookie } }))
      .status,
    200,
  );
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/desktop/socket', {
    headers: { Cookie: desktopCookie, Origin: base },
  });
  ws.binaryType = 'arraybuffer';
  const messages = [];
  let receive;
  ws.addEventListener('message', ({ data }) => {
    const bytes = Buffer.from(data);
    if (receive) {
      const callback = receive;
      receive = undefined;
      callback(bytes);
    } else messages.push(bytes);
  });
  const next = () =>
    messages.length
      ? Promise.resolve(messages.shift())
      : new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new Error('desktop RFB response timed out')),
            10_000,
          );
          receive = (data) => {
            clearTimeout(timer);
            resolve(data);
          };
        });
  try {
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener(
        'error',
        () => reject(new Error('authenticated desktop upgrade failed')),
        { once: true },
      );
    });
    const version = Buffer.from('RFB 003.008\n');
    assert.deepEqual(await next(), version);
    ws.send(version);
    assert.deepEqual(await next(), Buffer.from([1, 1]));
    ws.send(Buffer.from([1]));
    assert.deepEqual(await next(), Buffer.alloc(4));
    ws.send(Buffer.from([1]));
    const initialization = await next();
    assert.ok(initialization.length >= 24, 'actual VNC server initialization');
    assert.ok(initialization.readUInt16BE(0) > 0 && initialization.readUInt16BE(2) > 0);
    await exercise?.(ws);
  } finally {
    ws.close();
  }
}
async function waitForFocus(pids, previous) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const window = inspectWindows().find(
      ({ focused, id, pid }) => focused && id !== previous && pids.includes(pid),
    );
    if (window) return window;
    await delay(200);
  }
  throw new Error(`QQ window focus did not move from ${previous ?? 'the desktop'}`);
}
async function checkWindowSwitch(pids) {
  await checkAuthenticatedDesktop(async (ws) => {
    const sendKey = (key, down) => {
      const event = Buffer.from([4, Number(down), 0, 0, 0, 0, 0, 0]);
      event.writeUInt32BE(key, 4);
      ws.send(event);
    };
    let focused = await waitForFocus(pids);
    const seen = new Set([focused.pid]);
    const windowCount = inspectWindows().filter(
      ({ mapped, pid }) => mapped && pids.includes(pid),
    ).length;
    for (let i = 1; i < windowCount && seen.size < pids.length; i++) {
      // The browser toolbar sends this same shortcut through the authenticated RFB connection.
      sendKey(0xffe3, true); // Left Control
      sendKey(0xffe1, true); // Left Shift
      sendKey(0xffc9, true); // F12
      sendKey(0xffc9, false);
      sendKey(0xffe1, false);
      sendKey(0xffe3, false);
      focused = await waitForFocus(pids, focused.id);
      seen.add(focused.pid);
    }
    assert.deepEqual(seen, new Set(pids), 'the desktop shortcut can focus every QQ client');
  });
}
async function checkDesktopAndKernelGate({ fresh = false } = {}) {
  const system = await api('/api/system');
  assert.equal(system.hostname, 'nowluma');
  assert.equal(system.deployment.home, '/home/nowluma');
  assert.equal(system.deployment.uid, 1000);
  assert.equal(system.deployment.directories.qq, '/home/nowluma/.config/QQ');
  assert.equal(system.deployment.writable.qq, true);
  assert.equal(system.deployment.vncPort, 0);
  assert.equal(system.deployment.vncUrl, '/desktop/');
  assert.equal(system.deployment.canLaunchQq, true);
  docker('exec', '--user', '1000:1000', name, 'node', '/usr/local/lib/nowluma-healthcheck.cjs');
  const cjkFont = docker(
    'exec',
    '--user',
    '1000:1000',
    name,
    'fc-list',
    '-f',
    '%{file}\n',
    ':charset=4E2D',
  );
  const emojiFont = docker(
    'exec',
    '--user',
    '1000:1000',
    name,
    'fc-list',
    '-f',
    '%{file}\n',
    ':charset=1F600',
  );
  assert.ok(cjkFont, 'No installed font covers U+4E2D');
  assert.ok(emojiFont, 'No installed font covers U+1F600');
  await checkAuthenticatedDesktop();
  for (let attempt = 0; attempt < 60; attempt++) {
    const { list } = await api('/api/processes');
    assert.ok(Array.isArray(list));
    if (list.length > 0) {
      if (fresh) checkFreshProfile(list);
      for (const process of list) await checkUnselectedKernel(api, process);
      return list;
    }
    await delay(1000);
  }
  throw new Error('QQ started but native process discovery did not find it');
}
try {
  for (const volume of volumes) docker('volume', 'create', volume);
  start();
  await waitHealthy();
  await login();
  const initialProfiles = await checkDesktopAndKernelGate({ fresh: true });
  const primaryPid = initialProfiles[0].pid;
  await api('/api/system/settings', { vncPort: 6123 });

  const unauthenticated = await launchQq({ authenticated: false });
  assert.equal(unauthenticated.status, 401, 'launching QQ must require an admin session');
  const launched = await launchQq();
  assert.equal(launched.status, 202);
  assert.equal(typeof launched.body.pid, 'number');
  assert.ok(Number.isInteger(launched.body.pid) && launched.body.pid > 0);
  const extraPid = launched.body.pid;
  assert.notEqual(extraPid, primaryPid);
  await waitForPair(primaryPid, extraPid);
  await checkWindowSwitch([primaryPid, extraPid]);
  writeMarkers();
  const machineIdHash = docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`);
  await exitExtraAndRelaunch(primaryPid, extraPid);

  stop();
  docker('start', name);
  await waitHealthy();
  await login();
  await checkDesktopAndKernelGate();
  await waitForRestoredProfiles();
  checkMarkers();
  assert.equal(docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`), machineIdHash);
  stop();
  docker('rm', name);
  start();
  await waitHealthy();
  await login();
  await checkDesktopAndKernelGate();
  await waitForRestoredProfiles();
  checkMarkers();
  assert.equal(docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`), machineIdHash);
  assert.equal((await api('/api/system/settings')).settings.vncPort, 6123);
  await checkLaunchLimit();
  stop();
  console.log(
    'PASS: image startup, single fresh profile, admin-only QQ launch, mapped X11 windows and remote focus switching, per-profile HOME/XDG persistence, extra exit/reopen, instance limit, graceful stop, account kernel gate, authenticated same-origin desktop, config, complete HOME and machine ID across restart/recreation.',
  );
} catch (error) {
  console.error(error.message);
  try {
    console.error(docker('logs', '--tail', '150', name).replaceAll(password, '[redacted]'));
  } catch {
    /* preserve primary failure */
  }
  process.exitCode = 1;
} finally {
  try {
    docker('rm', '-f', name);
  } catch {
    /* it may already be absent */
  }
  for (const volume of volumes) {
    try {
      docker('volume', 'rm', volume);
    } catch {
      /* do not touch any non-test volume */
    }
  }
}
