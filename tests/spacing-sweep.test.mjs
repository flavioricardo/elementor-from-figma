import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { scripts, serve } from './helpers.mjs';
import { openPage } from '../skills/figma-elementor-fidelity/scripts/cdp.mjs';

test('sections inside a <main> container are listed one by one', async () => {
  const site = await serve();
  const page = await openPage(`${site.url}/sections.html`, { width: 1440 });
  try {
    const { sections, overflowX } = await page.evaluate(await readFile(join(scripts, 'spacing-sweep.js'), 'utf8'));
    assert.deepEqual(sections.map(({ id, y, gapAbove }) => [id, y, gapAbove]),
      [['head', 0, null], ['one', 100, 0], ['two', 240, 40], ['foot', 356, 0]]);
    assert.equal(overflowX, 0);
  } finally {
    await page.close();
    await site.close();
  }
});
