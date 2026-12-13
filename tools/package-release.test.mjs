import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetName, RELEASE_DOCUMENTS } from '../packages/common/src/release-assets.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(repoRoot, 'tools/package-release.mjs');
// Same archive implementation the release package uses.
const tar = createRequire(path.join(repoRoot, 'packages/core/package.json'))('tar');

function fixture({ version = '2.5.0-rc.1', target = 'linux-x64', files = {}, entries } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nowluma-package-'));
  const dist = path.join(root, 'dist');
  const contents = {
    'index.mjs': '// entry\n',
    'package.json': JSON.stringify({ version }),
    'check-node-version.cjs': '// guard\n',
    'launcher.sh': '#!/bin/sh\n',
    LICENSE: 'license\n',
    'LICENSING.md': 'linking permission\n',
    'EULA.md': 'eula\n',
    'PRIVACY.md': 'privacy\n',
    'client/index.html': '<!doctype html>\n',
    'native/sqlite/manifest.json': '{}\n',
    ...files,
  };
  for (const [name, body] of Object.entries(contents)) {
    const file = path.join(dist, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
  }
  const topLevel = [
    ...new Set([...Object.keys(contents), 'release.json'].map((name) => name.split('/')[0])),
  ].sort();
  fs.writeFileSync(
    path.join(dist, 'release.json'),
    JSON.stringify({ version, target, entries: entries ?? topLevel }, null, 2),
  );
  return { root, dist, out: path.join(root, 'out') };
}

function run(dist, out) {
  return execFileSync(process.execPath, [script, dist, out], { encoding: 'utf8', stdio: 'pipe' });
}

function failure(dist, out) {
  try {
    run(dist, out);
  } catch (error) {
    return error;
  }
  assert.fail('package-release.mjs must fail');
}

test('packages a linux-x64 release that reopens with its own manifest', async () => {
  const { dist, out } = fixture();
  const stdout = run(dist, out);
  const archive = path.join(out, assetName('2.5.0-rc.1', 'linux-x64'));
  assert.ok(fs.statSync(archive).isFile());
  assert.match(stdout, /SHA256: [0-9a-f]{64}/);

  const names = [];
  await tar.list({
    file: archive,
    onReadEntry: (entry) => names.push(entry.path.replace(/^\.\//, '')),
  });
  for (const name of ['release.json', ...RELEASE_DOCUMENTS, 'native/sqlite/manifest.json']) {
    assert.ok(names.includes(name), `archive is missing ${name}`);
  }
  assert.ok(!names.some((name) => /^(?:config|data|logs)\//.test(name)));
});

for (const document of ['EULA.md', 'LICENSING.md']) {
  test(`rejects a release without ${document}`, () => {
    const { dist, out } = fixture();
    fs.rmSync(path.join(dist, document));
    const error = failure(dist, out);
    assert.equal(error.status, 1);
    assert.ok(error.stderr.includes(`release is missing ${document}`));
  });
}

test('the shared layout check rejects a source map nested in the console assets', (t) => {
  const target = 'linux-x64';
  const files = ['glibc', 'musl'].map(
    (libc) => `prebuilds/${target}/@appthreat+sqlite3.${libc}.node`,
  );
  const { root, dist } = fixture({
    target,
    files: {
      'native/sqlite/manifest.json': JSON.stringify({
        target,
        package: '@appthreat/sqlite3',
        version: '9.1.0',
        nativeInterface: 1,
        files,
      }),
      'native/sqlite/LICENSE.sqlite3': 'license',
      ...Object.fromEntries(files.map((file) => [`native/sqlite/${file}`, 'binding'])),
      'client/assets/app.js.map': '{}',
    },
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const check = path.join(repoRoot, 'tools/check-release-layout.mjs');
  assert.throws(
    () => execFileSync(process.execPath, [check, dist], { stdio: 'pipe' }),
    /forbidden paths:[\s\S]*client[/\\]assets[/\\]app\.js\.map/,
  );
});

test('rejects a release that carries user data', () => {
  const { dist, out } = fixture({
    files: { 'data/accounts.db': 'sqlite' },
    entries: [
      'LICENSE',
      'EULA.md',
      'PRIVACY.md',
      'check-node-version.cjs',
      'client',
      'data',
      'index.mjs',
      'launcher.sh',
      'native',
      'package.json',
      'release.json',
    ],
  });
  const error = failure(dist, out);
  assert.equal(error.status, 1);
  assert.match(error.stderr, /must not contain user data: \.\/data\//);
});

test('rejects a release.json manifest that does not describe the archive', () => {
  const { dist, out } = fixture({ entries: ['index.mjs', 'package.json', 'release.json'] });
  const error = failure(dist, out);
  assert.equal(error.status, 1);
  assert.match(error.stderr, /do not match the release\.json manifest/);
});

test('rejects a Windows build, which ships as the one-click exe', () => {
  const { dist, out } = fixture({ target: 'win32-x64' });
  const error = failure(dist, out);
  assert.equal(error.status, 1);
  assert.match(error.stderr, /Linux packages come from a linux-x64 build/);
});
