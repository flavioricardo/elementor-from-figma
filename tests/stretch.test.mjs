import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, scripts, serve } from './helpers.mjs';
import { openPage } from '../skills/elementor-from-figma/scripts/cdp.mjs';

let site, dir;
before(async () => { site = await serve(); dir = await mkdtemp(join(tmpdir(), 'stretch-')); });
after(async () => { await site.close(); await rm(dir, { recursive: true, force: true }); });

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
  assert.deepEqual(pairs(problems), [['p#cut', 'cut'], ['p#off', 'off screen'], ['p#cut-at-side', 'cut'], ['p#label', 'over text'],
    ['p#photo-text', 'over image'], ['p#box', 'out of box']]);
  assert.deepEqual(pairs(warnings), [['p#ellipsis', 'shortened']]);
  assert.deepEqual([width, grow], [1440, 1.3]);
  assert.equal(problems[3].text, 'Ten letter');
  assert.match(problems[3].detail, /\$ 390/);
  assert.match(problems[4].detail, /img#photo/);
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

test('the command prints each problem, saves a capture and fails', async () => {
  const { code, stdout } = await run('stretch.mjs', dir, `${site.url}/stretch.html`, '1440');
  assert.equal(code, 1);
  assert.match(stdout, /❌ 1440 cut: "Twenty characters ok" \(p#cut\)/);
  assert.match(stdout, /⚠️ 1440 shortened: .*p#ellipsis/);
  assert.match(stdout, /1 text put back by the page/);
  assert.deepEqual((await readdir(dir)).map((name) => name.replace(/^.*?stretch/, '')), ['-html-1440-long.png']);
});

test('a page that holds passes at both default widths', async () => {
  const { code, stdout, stderr } = await run('stretch.mjs', dir, `${site.url}/page.html`, '--grow', '2');
  assert.equal(code, 0, stdout + stderr);
  assert.match(stdout, /✅ 1440: \d+ texts? made 100% longer/);
  assert.match(stdout, /✅ 360: /);
});

test('a page with no text to grow is not a clean result', async () => {
  const { code, stderr } = await run('stretch.mjs', dir, `${site.url}/page.html`, '360', '--skip', 'body');
  assert.equal(code, 1);
  assert.match(stderr, /no text was made longer/);
});

test('a bad argument never runs', async () => {
  const url = `${site.url}/page.html`;
  for (const args of [[], [dir], [dir, url, 'wide'], [dir, url, '--grow', '1'], [dir, url, '--grow', 'x'], [dir, url, '--skip'], [dir, url, '--nope']]) {
    const { code, stderr } = await run('stretch.mjs', ...args);
    assert.equal(code, 1, args.join(' '));
    assert.match(stderr, /usage:/, args.join(' '));
  }
});

test('a page that fails to open fails the run', async () => {
  const { code, stderr } = await run('stretch.mjs', dir, `${site.url}/nothing.html`, '360');
  assert.equal(code, 1);
  assert.match(stderr, /HTTP 404/);
});
