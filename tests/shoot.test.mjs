import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, serve } from './helpers.mjs';

let site, dir;
before(async () => { site = await serve(); dir = await mkdtemp(join(tmpdir(), 'shoot-')); });
after(async () => { await site.close(); await rm(dir, { recursive: true, force: true }); });

const size = async (file) => {
  const png = await readFile(file);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
};
const open = async (...args) => (await import('../skills/elementor-from-figma/scripts/cdp.mjs')).openPage(...args);

test('360 is really 360', async () => {
  const page = await open(`${site.url}/page.html`, { width: 360 });
  try {
    assert.equal(await page.evaluate('innerWidth'), 360);
    assert.equal((await page.screenshot(join(dir, '360.png'))).width, 360);
    assert.equal((await size(join(dir, '360.png'))).width, 360);
  } finally { await page.close(); }
});

test('waits for lazy images', async () => {
  const page = await open(`${site.url}/page.html`, { width: 1440 });
  try {
    assert.ok(await page.evaluate('document.getElementById("lazy").naturalWidth') > 0);
    assert.equal(await page.evaluate('document.getElementById("lazy").dataset.handled'), 'true');
    assert.equal(await page.evaluate('scrollY'), 0);
  } finally { await page.close(); }
});

test('waits for backgrounds that start loading during the scroll', async () => {
  const page = await open(`${site.url}/backgrounds.html`, { width: 1440 });
  try {
    const loaded = await page.evaluate('performance.getEntriesByType("resource").filter((entry) => entry.name.includes("slow.svg")).map((entry) => new URL(entry.name).search).sort()');
    assert.deepEqual([...new Set(loaded)], ['?element', '?pseudo']);
  } finally { await page.close(); }
});

test('evaluate rejects when the page throws', async () => {
  const page = await open(`${site.url}/page.html`, { width: 1440 });
  try {
    await assert.rejects(page.evaluate('missingFunction()'), /missingFunction is not defined/);
  } finally { await page.close(); }
});

test('full page at both default widths', async () => {
  const out = join(dir, 'full');
  const result = await run('shoot.mjs', out, `${site.url}/page.html`);
  assert.equal(result.code, 0, result.stderr);
  const files = (await readdir(out)).sort();
  assert.deepEqual(files.map((name) => /-(\d+)\.png$/.exec(name)[1]), ['1440', '360']);
  for (const name of files) assert.equal((await size(join(out, name))).height, 2500);
});

test('no viewport meta fails without an image', async () => {
  const out = join(dir, 'no-viewport');
  const result = await run('shoot.mjs', out, `${site.url}/no-viewport.html`, '360');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /asked 360, page laid out at 980/);
  assert.deepEqual(await readdir(out).catch(() => []), []);
});

test('redirect reported', async () => {
  const result = await run('shoot.mjs', join(dir, 'moved'), `${site.url}/moved`, '1440');
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /redirected to http:\/\/127\.0\.0\.1:\d+\/page\.html/);
});

for (const kind of ['meta', 'script']) {
  test(`a ${kind} redirect to an error page fails without an image`, async () => {
    const out = join(dir, `to-missing-${kind}`);
    const result = await run('shoot.mjs', out, `${site.url}/to-missing-${kind}.html`, '1440');
    assert.equal(result.code, 1, result.stdout);
    assert.match(result.stderr, /\/missing: HTTP 404/);
    assert.deepEqual(await readdir(out).catch(() => []), []);
  });
}

test('images that did not load are listed', async () => {
  const result = await run('shoot.mjs', join(dir, 'broken'), `${site.url}/broken-images.html`, '1440');
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /2 images did not load: /);
  assert.ok(result.stdout.includes(`${site.url}/missing.jpg`) && result.stdout.includes(`${site.url}/missing-background.jpg`), result.stdout);
  assert.doesNotMatch((await run('shoot.mjs', join(dir, 'fine'), `${site.url}/page.html`, '1440')).stdout, /did not load/);
});

test('a page that never answers fails', { timeout: 15_000 }, async () => {
  await assert.rejects(open(`${site.url}/silent`, { width: 1440, loadTimeout: 1000 }), /timed out after 1s waiting for .*\/silent to load/);
});

test('unreachable page fails', async () => {
  const result = await run('shoot.mjs', join(dir, 'down'), 'http://127.0.0.1:1/', '1440');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /ERR_/);
});

test('HTTP error page fails', async () => {
  const result = await run('shoot.mjs', join(dir, 'missing'), `${site.url}/nope.html`, '1440');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /HTTP 404/);
});

test('horizontal overflow is reported and still captured at the asked width', async () => {
  const out = join(dir, 'overflow');
  const result = await run('shoot.mjs', out, `${site.url}/overflow.html`, '360');
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /overflows sideways by 140px/);
  assert.equal((await size(join(out, (await readdir(out))[0]))).width, 360);
});

test('waits for entrance animations, ignores endless ones', async () => {
  const page = await open(`${site.url}/overflow.html`, { width: 1440 });
  try {
    assert.equal(await page.evaluate('getComputedStyle(document.getElementById("enter")).opacity'), '1');
  } finally { await page.close(); }
});

test('refuses a capture taller than Chrome can render', async () => {
  const page = await open(`${site.url}/page.html`, { width: 1440 });
  try {
    await page.evaluate('document.querySelector(".top").style.height = "20000px"');
    await assert.rejects(page.screenshot(join(dir, 'tall.png')), /20100px tall/);
  } finally { await page.close(); }
});
