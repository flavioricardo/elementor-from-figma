import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { scripts, serve } from './helpers.mjs';
import { openPage } from '../skills/figma-elementor-fidelity/scripts/cdp.mjs';

const json = async (file) => JSON.parse(await readFile(new URL(`../demo/${file}`, import.meta.url), 'utf8'));
const { frames } = await json('figma/nodes.json');

for (const [name, width] of [['desktop', 1440], ['mobile', 360]]) {
  const frame = frames.find((candidate) => candidate.width === width);

  test(`${name} spec is generated from the Figma nodes`, async () => {
    const { makeSpec } = await import('../demo/specs/make-specs.mjs');
    assert.deepEqual(await json(`specs/${name}.json`), makeSpec(frame));
  });

  test(`${name} spec measures every text of the frame`, async () => {
    const spec = await json(`specs/${name}.json`);
    const measured = new Set(spec.elements.filter((element) => element.type).map((element) => element.node));
    const texts = frame.nodes.filter((node) => node.text);
    assert.ok(texts.length > 25);
    assert.deepEqual(texts.filter((node) => !measured.has(node.id)).map((node) => node.path), []);
  });

  test(`${name} spec measures the color of every icon`, async () => {
    const spec = await json(`specs/${name}.json`);
    const measured = new Set(spec.elements.filter((element) => element.stroke).map((element) => element.node));
    const icons = frame.nodes.filter((node) => node.stroke);
    assert.equal(icons.length, width === 360 ? 9 : 8);
    assert.deepEqual(icons.filter((node) => !measured.has(node.id)).map((node) => node.path), []);
  });

  test(`${name} spec has unique names and selectors that measureFrame accepts`, async () => {
    const spec = await json(`specs/${name}.json`);
    for (const key of ['name', 'selector', 'node']) {
      assert.equal(new Set(spec.elements.map((element) => element[key])).size, spec.elements.length, key);
    }
    const site = await serve();
    const page = await openPage(`${site.url}/measure.html`, { width });
    try {
      await page.evaluate(await readFile(join(scripts, 'measure-frame.js'), 'utf8'));
      const { summary } = await page.evaluate(`measureFrame(${JSON.stringify(spec)})`);
      assert.equal(summary.missing, spec.elements.length);
    } finally {
      await page.close();
      await site.close();
    }
  });
}
