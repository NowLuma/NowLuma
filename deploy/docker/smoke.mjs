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
const profilesHome = `${primaryHome}/qq-instances`;
const profileHomes = [primaryHome, ...[2, 3, 4, 5].map((slot) => `${profilesHome}/${slot}`)];
const markers = profileHomes.flatMap((home) => [
  `${home}/.config/QQ/ci-marker`,
  `${home}/.local/share/ci-marker`,
]);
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
async function waitForHomes(homes) {
  const profiles = await waitForProfiles(
    `QQ profiles did not appear at ${homes.join(', ')}`,
    (candidates) =>
      candidates.length === homes.length &&
      homes.every((home) => candidates.some((profile) => profile.environment.HOME === home)),
  );
  const bus = profiles[0].environment.DBUS_SESSION_BUS_ADDRESS;
  assert.ok(bus);
  return homes.map((home) => {
    const profile = profiles.find((candidate) => candidate.environment.HOME === home);
    assertProfile(profile, home);
    assert.equal(profile.environment.DBUS_SESSION_BUS_ADDRESS, bus);
    return profile.pid;
  });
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
    '-eu',
    '-c',
    'for marker in "$@"; do mkdir -p "$(dirname "$marker")"; printf saved > "$marker"; done',
    'sh',
    ...markers,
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
    'if [ -d "$1" ]; then find "$1" -mindepth 1 -maxdepth 1 -type d; fi',
    'sh',
    profilesHome,
  );
  assert.equal(extra, '', 'a fresh volume must not contain extra QQ profiles');
}
const windowsPath = '/api/processes/instances';
async function stopWindow(id, pid) {
  assert.equal((await api(`${windowsPath}/${id}/stop`, { pid })).success, true);
  await waitForProcessExit(pid);
}
async function checkWindowLifecycle(pids) {
  const [primary, extra] = pids;
  const label = 'Work · 客服';
  await api(`${windowsPath}/1/rename`, { label });
  const stale = await fetch(`${base}${windowsPath}/1/stop`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Nowluma-Token': token },
    body: JSON.stringify({ pid: extra }),
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(stale.status, 409);
  assert.deepEqual(await waitForHomes(profileHomes), pids);

  // A crash replaces only the affected child. Wait for both discovery and a real window.
  docker('exec', '--user', '1000:1000', name, 'kill', '-KILL', String(extra));
  await waitForProcessExit(extra);
  const recovered = await waitForHomes(profileHomes);
  assert.notEqual(recovered[1], extra);
  assert.deepEqual(recovered.with(1, extra), pids);
  await waitForMappedWindows(recovered);
  checkMarkers();

  await stopWindow(1, primary);
  assert.deepEqual(await waitForHomes(profileHomes.slice(1)), recovered.slice(1));
  docker('exec', '--user', '1000:1000', name, 'node', '/usr/local/lib/nowluma-healthcheck.cjs');
  const fresh = await launchQq();
  assert.equal(fresh.status, 202);
  assert.equal(fresh.body.id, 6, 'creating a profile must not reuse the stopped primary');
  assert.deepEqual(await waitForHomes([...profileHomes.slice(1), `${profilesHome}/6`]), [
    ...recovered.slice(1),
    fresh.body.pid,
  ]);
  await waitForMappedWindows([fresh.body.pid]);
  await stopWindow(6, fresh.body.pid);
  const reopened = await api(`${windowsPath}/1/start`, {});
  assert.equal(reopened.id, 1);
  assert.notEqual(reopened.pid, primary);
  assert.deepEqual(await waitForHomes(profileHomes), recovered.with(0, reopened.pid));
  await waitForMappedWindows([reopened.pid]);
  checkMarkers();
  await stopWindow(1, reopened.pid);
}

async function checkRestoredWindows() {
  const pids = await waitForHomes(profileHomes.slice(1));
  await waitForMappedWindows(pids);
  const { instances } = await api(windowsPath);
  assert.deepEqual(instances[0], { id: 1, label: 'Work · 客服', state: 'stopped', pid: null });
  assert.deepEqual(
    instances.slice(1, 5).map(({ pid }) => pid),
    pids,
  );
  assert.deepEqual(instances[5], { id: 6, label: '', state: 'stopped', pid: null });
  checkMarkers();
}

async function launchAdditionalClients(primaryPid) {
  const pids = [primaryPid];
  for (const home of profileHomes.slice(1)) {
    const response = await launchQq();
    assert.equal(response.status, 202, `HTTP ${response.status} launching QQ at ${home}`);
    const pid = response.body.pid;
    assert.ok(Number.isInteger(pid) && pid > 0, `expected a QQ pid for ${home}`);
    pids.push(pid);
    await waitForMappedWindows([pid]);
  }

  assert.deepEqual(await waitForHomes(profileHomes), pids, 'each QQ must own its profile');
  await checkWindowSwitch(pids);
  return pids;
}
async function checkAuthenticatedDesktop() {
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
  let focused = await waitForFocus(pids);
  const seen = new Set([focused.pid]);
  const windowCount = inspectWindows().filter(
    ({ mapped, pid }) => mapped && pids.includes(pid),
  ).length;
  for (let i = 1; i < windowCount && seen.size < pids.length; i++) {
    const response = await fetch(`${base}/desktop/switch-window`, {
      method: 'POST',
      headers: { Cookie: desktopCookie, Origin: base },
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(response.status, 204, 'authenticated switch window action');
    focused = await waitForFocus(pids, focused.id);
    seen.add(focused.pid);
  }
  assert.deepEqual(seen, new Set(pids), 'the desktop action can focus every QQ client');
  const target = focused.pid === pids[0] ? 2 : 1;
  const response = await fetch(`${base}/desktop/switch-window?instance=${target}`, {
    method: 'POST',
    headers: { Cookie: desktopCookie, Origin: base },
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, 204);
  await waitForFocus([pids[target - 1]], focused.id);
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
  const pids = await launchAdditionalClients(primaryPid);
  writeMarkers();
  const machineIdHash = docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`);
  await checkWindowLifecycle(pids);

  stop();
  docker('start', name);
  await waitHealthy();
  await login();
  await checkDesktopAndKernelGate();
  await checkRestoredWindows();
  assert.equal(docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`), machineIdHash);
  stop();
  docker('rm', name);
  start();
  await waitHealthy();
  await login();
  await checkDesktopAndKernelGate();
  await checkRestoredWindows();
  assert.equal(docker('exec', name, 'sha256sum', `${primaryHome}/.machine-id`), machineIdHash);
  assert.equal((await api('/api/system/settings')).settings.vncPort, 6123);
  const primaryAgain = await api(`${windowsPath}/1/start`, {});
  assert.equal((await waitForHomes(profileHomes))[0], primaryAgain.pid);
  await waitForMappedWindows([primaryAgain.pid]);
  checkMarkers();
  stop();
  console.log(
    'PASS: five mapped QQ clients, direct and cyclic focus, crash recovery, stale-stop rejection, primary stop and reopen, fresh allocation, labels and stopped profiles across restart/recreation, persistent HOME and machine ID, desktop auth and kernel gate.',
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
