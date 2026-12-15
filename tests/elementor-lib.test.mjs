import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scripts } from './helpers.mjs';

// Set PHP=/path/to/php if it is not on the PATH. CI always has it.
const php = process.env.PHP ?? 'php';
const missing = !process.env.CI && spawnSync(php, ['-v']).error ? 'PHP not found' : false;

test('backups, restores and CSS changes are safe', { skip: missing }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'efw-'));
  try {
    const result = spawnSync(php, ['-d', 'display_errors=stderr', fileURLToPath(new URL('./fixtures/elementor-lib.php', import.meta.url)), join(scripts, 'elementor-lib.php')],
      { encoding: 'utf8', env: { ...process.env, EFW_BACKUP_DIR: dir } });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.deepEqual(JSON.parse(result.stdout), {
      different_files: true,
      restored: true,
      restore_saved_later_work: true,
      refused: { 'no data': true, 'no settings': true, 'broken data': true },
      back_to_empty: true,
      wrong_id_refused: true,
      wrong_id_clean: true,
      no_elementor_data_warns: true,
      free_elementor_warns: true,
      pro_is_appended: true,
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
