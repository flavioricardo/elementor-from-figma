import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { scripts } from './helpers.mjs';

// The stand-in PHP prints its PATH, one folder per line.
test('PHP finds the DLLs of its extensions on Windows', { skip: process.platform !== 'win32' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'localwp-'));
  try {
    const bin = join(dir, 'Local/lightning-services/php-8.2.0+0/bin/win64');
    const cli = join(dir, 'Programs/Local/resources/extraResources/bin/wp-cli');
    await mkdir(join(bin, 'ImageMagick'), { recursive: true });
    await mkdir(cli, { recursive: true });
    await writeFile(join(bin, 'php.exe'), '#!/bin/sh\necho "$PATH" | tr ":" "\\n"\n');
    await chmod(join(bin, 'php.exe'), 0o755);
    await writeFile(join(cli, 'wp-cli.phar'), '');
    await writeFile(join(dir, 'Local/sites.json'), JSON.stringify({
      abc: { name: 'site', domain: 'site.local', path: dir, services: { php: { version: '8.2.0' }, mysql: { ports: { MYSQL: [1] } } } },
    }));
    const { stdout } = await promisify(execFile)('bash', [join(scripts, 'localwp-wp.sh').replaceAll('\\', '/'), 'site', 'option', 'get', 'home'],
      { env: { ...process.env, APPDATA: dir, LOCALAPPDATA: dir } });
    const [first, second] = stdout.split('\n');
    assert.match(first, /^\/.+\/php-8\.2\.0\+0\/bin\/win64$/);
    assert.equal(second, `${first}/ImageMagick`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
