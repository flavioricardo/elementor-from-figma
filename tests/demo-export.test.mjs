import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const demo = (file) => fileURLToPath(new URL(`../demo/${file}`, import.meta.url));
const IMAGES = 'https://raw.githubusercontent.com/flavioricardo/figma-elementor-fidelity/main/demo/images/';
const source = () => readFileSync(demo('home.json'), 'utf8');

test('home.json is what the generator writes', () => {
  assert.equal(execFileSync(process.execPath, [demo('build/make-page.mjs')], { encoding: 'utf8' }), source());
});

test('home.json is an Elementor page template', () => {
  const { version, type, title, content } = JSON.parse(source());
  assert.deepEqual([version, type, title], ['0.4', 'page', 'Crosslace']);
  assert.ok(content.length > 1);
});

test('home.json has no local address', () => {
  assert.doesNotMatch(source(), /\.local\b|localhost|figma-fidelity-demo/);
});

test('every image of home.json is public and in the repo', () => {
  const urls = [];
  JSON.stringify(JSON.parse(source()), (key, value) => {
    if (key === 'url' && /\.(svg|png|jpe?g|webp)$/.test(value)) urls.push(value);
    return value;
  });
  assert.ok(urls.length >= 8, `${urls.length} images`);
  for (const url of urls) {
    assert.ok(url.startsWith(IMAGES), url);
    assert.ok(existsSync(demo(`images/${url.slice(IMAGES.length)}`)), url);
  }
});

test('every element id of home.json is unique', () => {
  const ids = [];
  const walk = (elements) => elements.forEach((element) => { ids.push(element.id); walk(element.elements); });
  walk(JSON.parse(source()).content);
  assert.equal(new Set(ids).size, ids.length);
});

test('the demo README repeats the measured numbers', () => {
  const readme = readFileSync(demo('README.md'), 'utf8');
  for (const [name, label] of [['desktop', 'Desktop, 1440px'], ['mobile', 'Mobile, 360px']]) {
    const [, ok, off] = readFileSync(demo(`results/${name}.md`), 'utf8').match(/: (\d+) ok, (\d+) off, 0 accepted, 0 missing, 0 ambiguous/);
    assert.ok(readme.includes(`| ${label} | ${+ok + +off} | ${ok} | ${off} |`), name);
  }
});

test('the mobile menu closes when a link is chosen', async () => {
  const { openPage } = await import('../skills/figma-elementor-fidelity/scripts/cdp.mjs');
  const header = JSON.parse(source()).content.find((element) => element.settings.css_classes === 'fd-header');
  const { html } = header.elements.find((element) => element.settings._css_classes === 'fd-header-menu').settings;
  const page = await openPage(`data:text/html,${encodeURIComponent(`<meta name="viewport" content="width=device-width">${html}`)}`, { width: 360 });
  try {
    assert.equal(await page.evaluate("(() => { const menu = document.querySelector('.fd-menu'); menu.open = true; menu.querySelector('nav a').click(); return menu.open; })()"), false);
  } finally {
    await page.close();
  }
});
