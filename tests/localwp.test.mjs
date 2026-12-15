import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { scripts } from './helpers.mjs';

const windows = { skip: process.platform !== 'win32' };

/** Runs the wrapper against a made-up Local folder whose PHP is the given shell script. */
async function wp(standIn, args, env = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'localwp-'));
  try {
    const bin = join(dir, 'Local/lightning-services/php-8.2.0+0/bin/win64');
    const cli = join(dir, 'Programs/Local/resources/extraResources/bin/wp-cli');
    await mkdir(join(bin, 'ImageMagick'), { recursive: true });
    await mkdir(cli, { recursive: true });
    await writeFile(join(bin, 'php.exe'), `#!/bin/sh\n${standIn}\n`);
    await chmod(join(bin, 'php.exe'), 0o755);
    await writeFile(join(cli, 'wp-cli.phar'), '');
    await writeFile(join(dir, 'Local/sites.json'), JSON.stringify({
      abc: { name: 'site', domain: 'site.local', path: dir, services: { php: { version: '8.2.0' }, mysql: { ports: { MYSQL: [1] } } } },
    }));
    const { stdout } = await promisify(execFile)('bash', [join(scripts, 'localwp-wp.sh').replaceAll('\\', '/'), 'site', ...args],
      { env: { ...process.env, APPDATA: dir, LOCALAPPDATA: dir, ...env } });
    return stdout;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('PHP finds the DLLs of its extensions on Windows', windows, async () => {
  const stdout = await wp('echo "$PATH" | tr ":" "\\n"', ['option', 'get', 'home']);
  const [first, second] = stdout.split('\n');
  assert.match(first, /^\/.+\/php-8\.2\.0\+0\/bin\/win64$/);
  assert.equal(second, `${first}/ImageMagick`);
});

// Git Bash rewrites arguments that look like paths when it starts a Windows
// program, so the stand-in hands them to one: node.
test('arguments that start with a slash reach WP-CLI unchanged on Windows', windows, async () => {
  const print = 'exec "$NODE" -p "JSON.stringify(process.argv.slice(1))" -- "$@"';
  const received = async (...args) => JSON.parse(await wp(print, args, { NODE: process.execPath })).slice(-args.length);
  const literal = ['search-replace', 'http://mysite.local/wp-content', '/wp-content', '/%postname%/', '--url=/shop', '/wp-content/uploads'];
  assert.deepEqual(await received(...literal), literal);

  const file = join(scripts, 'elementor-flush.php').replaceAll('\\', '/');
  const posix = file.replace(/^(\w):/, (_, drive) => `/${drive.toLowerCase()}`);
  const output = posix.replace('elementor-flush.php', 'new-export.sql');
  assert.deepEqual((await received('eval-file', posix, output, `--file=${posix}`)).map((arg) => arg.toLowerCase()),
    ['eval-file', file, file.replace('elementor-flush.php', 'new-export.sql'), `--file=${file}`].map((arg) => arg.toLowerCase()));
});
