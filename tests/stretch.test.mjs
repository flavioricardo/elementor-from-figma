import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { scripts, serve } from './helpers.mjs';
import { openPage } from '../skills/elementor-from-figma/scripts/cdp.mjs';

let site;
before(async () => { site = await serve(); });
after(() => site.close());

/** A run changes the page, so every test opens its own. `read` lists ids whose text comes back too. */
async function stretch(options = {}, read = []) {
  const page = await openPage(`${site.url}/stretch.html`, { width: 1440 });
  try {
    await page.evaluate(await readFile(join(scripts, 'stretch-text.js'), 'utf8'));
    const report = await page.evaluate(`stretchText(${JSON.stringify(options)})`);
    const texts = await page.evaluate(`Object.fromEntries(${JSON.stringify(read)}.map((id) => [id, document.getElementById(id).textContent]))`);
    return { ...report, texts };
  } finally {
    await page.close();
  }
}
const pairs = (findings) => findings.map(({ element, problem }) => [element, problem]);

test('each text that breaks is reported once, and nothing else is', async () => {
  const { problems, warnings, width, grow } = await stretch();
  assert.deepEqual(pairs(problems), [['p#cut', 'cut'], ['p#off', 'off screen'], ['p#label', 'over text'],
    ['p#photo-text', 'over image'], ['p#box', 'out of box']]);
  assert.deepEqual(pairs(warnings), [['p#ellipsis', 'shortened']]);
  assert.deepEqual([width, grow], [1440, 1.3]);
  assert.equal(problems[2].text, 'Ten letter');
  assert.match(problems[2].detail, /\$ 390/);
  assert.match(problems[3].detail, /img#photo/);
});

test('text grows by the asked amount; logo, prices and skipped text stay', async () => {
  const report = await stretch({ grow: 1.5, skip: '#fluid' }, ['cut', 'todo', 'logo', 'home', 'price', 'fluid', 'hidden', 'closed']);
  assert.deepEqual(report.texts, { cut: 'Twenty characters ok Twenty ch', todo: 'Ten letter Ten', logo: 'Brand', home: 'Home',
    price: '$ 390', fluid: 'A paragraph that grows with its text.', hidden: 'Hidden text here',
    closed: 'Closed answer text' });
  assert.equal(report.kept, 3);
});

test('text that the page writes back is counted as not tested', async () => {
  const { rewritten, stretched } = await stretch();
  assert.equal(rewritten, 1);
  assert.ok(stretched > 10);
});

test('an invalid skip selector throws', async () => {
  await assert.rejects(stretch({ skip: '((' }), /selector/);
});
