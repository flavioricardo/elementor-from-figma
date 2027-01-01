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
  assert.deepEqual(report.kept, ['A paragraph that grows with its text.', 'Brand', 'Home']);
});

test('text that the page writes back is counted as not tested', async () => {
  const { rewritten, stretched } = await stretch();
  assert.equal(rewritten, 1);
  assert.ok(stretched > 10);
});

test('an invalid skip selector throws', async () => {
  await assert.rejects(stretch({ skip: '((' }), /selector/);
});

/** Checks a few lines of HTML at 1440, in a page of its own. */
async function check(html, options = {}) {
  const page = await openPage(`data:text/html,${encodeURIComponent(`<!doctype html><meta name="viewport" content="width=device-width"><style>
    body { margin: 0; font: 20px/24px monospace } p, h2 { margin: 0; font: inherit } .line { white-space: nowrap; overflow: hidden }</style>${html}`)}`, { width: 1440 });
  try {
    await page.evaluate(await readFile(join(scripts, 'stretch-text.js'), 'utf8'));
    const report = await page.evaluate(`stretchText(${JSON.stringify(options)})`);
    return { ...report, found: pairs(report.problems) };
  } finally {
    await page.close();
  }
}

test('an address that cannot be read is not a home link', async () => {
  assert.equal((await check('<a href="http://">Read more here</a>')).stretched, 1);
});

test('texts of one pinned bar are compared with each other, not with the page', async () => {
  const bar = (style) => `<header style="${style}; top: 0; width: 100%; height: 24px"><p id="a" style="position: absolute; left: 0">Ten letter</p><p style="position: absolute; left: 130px">$ 390</p></header>
    <p style="height: 2000px">Text that the bar covers by design</p>`;
  for (const style of ['position: sticky', 'position: fixed']) assert.deepEqual((await check(bar(style))).found, [['p#a', 'over text']], style);
});

test('a class with "logo" on a wrapper does not spare what is inside', async () => {
  const menu = '<p id="cut" class="line" style="width: 130px">Contact us</p><a href="/a">One</a><a href="/b">Two</a>';
  assert.deepEqual((await check(`<header class="site-header has-logo">${menu}</header>`)).found, [['p#cut', 'cut']]);
  assert.deepEqual((await check('<section class="logo-cloud"><h2 id="cut" class="line" style="width: 130px">Trusted by</h2></section>')).found, [['h2#cut', 'cut']]);
});

test('text that ends up behind the next section is covered', async () => {
  const { problems } = await check(`<section style="height: 24px"><p id="a" style="width: 250px">Twenty characters ok</p></section>
    <section id="next" style="position: relative; background: #fff; height: 1200px"></section>`);
  assert.deepEqual(pairs(problems), [['p#a', 'covered']]);
  assert.match(problems[0].detail, /section#next/);
});

test('text behind a pinned bar, or hidden from the start, is not reported', async () => {
  const photo = '<img alt="" style="width: 250px; height: 30px" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E">';
  for (const html of [
    `<p style="width: 250px">Twenty characters ok</p><div style="position: fixed; top: 26px; left: 0; width: 400px; height: 40px">${photo}</div>`,
    '<p style="width: 250px">Twenty characters ok</p><div style="position: fixed; top: 24px; left: 0; width: 400px; height: 40px; background: #fff"></div>',
    '<p style="width: 250px">Twenty characters ok</p><div style="position: absolute; top: 0; left: 0; width: 400px; height: 90px; background: #fff"></div>',
  ]) assert.deepEqual((await check(html)).found, [], html);
});

test('text over a map or a form field is reported', async () => {
  for (const thing of ['<iframe id="x" style="position: absolute; top: 26px; left: 0; border: 0"></iframe>', '<input id="x" style="position: absolute; top: 26px; left: 0">']) {
    const { found } = await check(`<p id="a" style="width: 250px; position: relative; z-index: 1">Twenty characters ok</p>${thing}`);
    assert.deepEqual(found, [['p#a', 'over image']], thing);
  }
});

test('a moving strip is counted as not tested', async () => {
  const { found, moving } = await check(`<style>@keyframes go { to { transform: translateX(-50%) } }</style><div style="overflow: hidden; width: 600px">
    <div style="display: flex; gap: 20px; width: max-content; animation: go 20s linear infinite">${'<p>Free shipping</p>'.repeat(8)}</div></div><p>Other text</p>`);
  assert.deepEqual(found, []);
  assert.ok(moving >= 3, `${moving}`);
});

test('an endless animation on a pseudo-element does not move the text', async () => {
  const { found, moving } = await check(`<style>@keyframes go { to { transform: translateX(50%) } } #a::before { content: ""; position: absolute; animation: go 2s linear infinite }</style>
    <p id="a" class="line" style="width: 130px">Ten letter</p>`);
  assert.deepEqual([found, moving], [[['p#a', 'cut']], 0]);
});

test('a text that was already shortened does not leave the card around it', async () => {
  const { found } = await check(`<div style="background: #eee; padding: 30px; width: 250px"><p style="display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden">
    A description that takes three lines of its card here.</p></div>`);
  assert.deepEqual(found, []);
});

test('the hidden part of a cropped image covers nothing', async () => {
  const { found } = await check(`<p style="width: 400px" class="line">Twenty characters ok</p><div style="position: absolute; top: 0; left: 420px; width: 300px; height: 90px; overflow: hidden">
    <img alt="" style="position: absolute; left: -140px; width: 500px; height: 90px" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"></div>`);
  assert.deepEqual(found, []);
});

test('the back of a flip box is not on the page', async () => {
  const face = 'position: absolute; inset: 0; backface-visibility: hidden';
  const { found, stretched } = await check(`<div style="position: relative; width: 250px; height: 200px"><div style="${face}"><p>Twenty characters ok</p></div>
    <div style="${face}; transform: rotateX(180deg)"><p style="position: absolute; top: 30px">The back of the box</p></div></div>`);
  assert.deepEqual([found, stretched], [[], 1]);
});

test('a skip selector that matches nothing throws', async () => {
  await assert.rejects(check('<p>Some text</p>', { skip: '.typo' }), /matches nothing/);
});

test('a page too tall to capture whole still reports', async () => {
  const out = join(dir, 'tall');
  const { code, stdout } = await run('stretch.mjs', out, `${site.url}/tall.html`, '360');
  assert.equal(code, 1);
  assert.match(stdout, /❌ 360 cut: "Ten letter"/);
  assert.match(stdout, /first 16384px/);
  assert.equal((await readdir(out)).length, 1);
});

test('the command prints each problem, saves a capture and fails', async () => {
  const { code, stdout } = await run('stretch.mjs', join(dir, 'broken'), `${site.url}/stretch.html`, '1440');
  assert.equal(code, 1);
  assert.match(stdout, /❌ 1440 cut: "Twenty characters ok" \(p#cut\)/);
  assert.match(stdout, /⚠️ 1440 shortened: .*p#ellipsis/);
  assert.match(stdout, /1 text put back by the page/);
  assert.deepEqual((await readdir(join(dir, 'broken'))).map((name) => name.replace(/^.*?stretch/, '')), ['-html-1440-long.png']);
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
