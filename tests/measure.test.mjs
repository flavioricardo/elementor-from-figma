import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, scripts, serve } from './helpers.mjs';
import { openPage } from '../skills/elementor-from-figma/scripts/cdp.mjs';

let site, dir, page;
before(async () => {
  site = await serve();
  dir = await mkdtemp(join(tmpdir(), 'measure-'));
  page = await openPage(`${site.url}/measure.html`, { width: 1440 });
  await page.evaluate(await readFile(join(scripts, 'measure-frame.js'), 'utf8'));
});
after(async () => {
  await page?.close();
  await site.close();
  await rm(dir, { recursive: true, force: true });
});

const spec = (...elements) => ({ frame: 'Test / Desktop', width: 1440, tolerance: 2, elements });
const measure = (value) => page.evaluate(`measureFrame(${JSON.stringify(value)})`);
const row = (report, prop) => report.rows.find((candidate) => candidate.prop === prop);

test('box is compared in document coordinates, within the tolerance', async () => {
  await page.evaluate('scrollTo(0, 500)');
  const report = await measure(spec({ name: 'Box', selector: '.box', box: { x: 98, y: 1200, w: 297, h: 80 } }));
  await page.evaluate('scrollTo(0, 0)');
  assert.deepEqual(row(report, 'box.x'), { name: 'Box', prop: 'box.x', expected: 98, actual: 100, delta: 2, status: 'ok' });
  assert.equal(row(report, 'box.y').status, 'ok');
  assert.deepEqual(row(report, 'box.w'), { name: 'Box', prop: 'box.w', expected: 297, actual: 300, delta: 3, status: 'off' });
  assert.deepEqual(report.summary, { ok: 3, off: 1, accepted: 0, missing: 0, ambiguous: 0 });
});

test('matching type is ok', async () => {
  const report = await measure(spec({ name: 'Title', selector: '.title', color: '#101828',
    type: { family: 'Fixture Sans', size: 56, weight: 600, lineHeight: 64, letterSpacing: -0.56 } }));
  assert.equal(report.summary.off, 0, JSON.stringify(report.rows));
  assert.equal(report.summary.ok, 7);
  assert.equal(row(report, 'type.webfont').actual, 'loaded');
});

test('type has no tolerance', async () => {
  const report = await measure(spec({ name: 'Title', selector: '.title', type: { size: 55, weight: 500 } }));
  assert.deepEqual([row(report, 'type.size').status, row(report, 'type.size').delta], ['off', 1]);
  assert.equal(row(report, 'type.weight').status, 'off');
});

test('colors compare by value, including alpha', async () => {
  const report = await measure(spec(
    { name: 'Same', selector: '.box', background: '#10182880' },
    { name: 'Opaque', selector: '.box', background: '#101828' }));
  assert.deepEqual(report.rows.map(({ name, status }) => [name, status]), [['Same', 'ok'], ['Opaque', 'off']]);
});

test('icon colors are read from the shapes inside the svg', async () => {
  const icon = (name, selector, values) => ({ name, selector, ...values });
  const report = await measure(spec(
    icon('Same', '.icon', { stroke: '#8ED4C5', fill: 'none' }),
    icon('Recolored', '.icon', { stroke: '#2B1638' }),
    icon('Filled', '.icon-filled', { stroke: '#8ED4C5', fill: 'none' }),
    icon('One shape differs', '.icon-mixed', { stroke: '#8ED4C5' })));
  assert.deepEqual(report.rows.map(({ name, prop, status }) => [name, prop, status]), [
    ['Same', 'stroke', 'ok'], ['Same', 'fill', 'ok'], ['Recolored', 'stroke', 'off'],
    ['Filled', 'stroke', 'ok'], ['Filled', 'fill', 'off'], ['One shape differs', 'stroke', 'off']]);
});

test('icon colors ignore clip paths and shapes without that color', async () => {
  const report = await measure(spec({ name: 'Exported', selector: '.icon-exported', stroke: '#8ED4C5', fill: '#2B1638' }));
  assert.deepEqual(report.rows.map(({ prop, status }) => [prop, status]), [['stroke', 'ok'], ['fill', 'ok']], JSON.stringify(report.rows));
});

const accepting = (value, h = 70) => spec({ name: 'Box', selector: '.box', box: { h }, accept: { 'box.h': { reason: 'longer copy', value } } });

test('accepted keeps the delta and the reason while the page has the accepted value', async () => {
  for (const value of [78, 80, 82]) {
    const report = await measure(accepting(value));
    assert.deepEqual(report.rows, [{ name: 'Box', prop: 'box.h', expected: 70, actual: 80, delta: 10, status: 'accepted', reason: 'longer copy' }]);
  }
});

test('an accepted deviation that changed is off again', async () => {
  for (const value of [75, 77, 83, 120]) {
    const { rows, summary } = await measure(accepting(value));
    assert.equal(summary.off, 1, `${value}`);
    assert.equal(rows[0].reason, 'longer copy');
    assert.equal(rows[0].note, `accepted at ${value}, changed since`);
  }
});

test('an accept that is no longer needed is ok, with a note', async () => {
  const { rows } = await measure(accepting(90, 80));
  assert.deepEqual([rows[0].status, rows[0].note], ['ok', 'accept can be removed']);
});

test('a reason without a value still accepts, with a note that gives the value', async () => {
  const { rows } = await measure(spec({ name: 'Box', selector: '.box', box: { h: 70 }, accept: { 'box.h': 'longer copy' } }));
  assert.deepEqual([rows[0].status, rows[0].reason, rows[0].note], ['accepted', 'longer copy', 'any value is accepted: add "value": 80']);
});

test('accepted colors and fonts are compared like the Figma ones', async () => {
  const title = (accept) => measure(spec({ name: 'Title', selector: '.title', color: '#ff0000', type: { size: 10 }, accept }));
  const { rows } = await title({ color: 'brand', 'type.size': 'x' });
  const [size, color] = ['type.size', 'color'].map((prop) => rows.find((candidate) => candidate.prop === prop).actual);
  const hex = `#${color.match(/\d+/g).slice(0, 3).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
  const same = await title({ color: { reason: 'brand', value: hex }, 'type.size': { reason: 'x', value: size } });
  assert.equal(same.summary.accepted, 2);
  const moved = await title({ color: { reason: 'brand', value: '#00ff00' }, 'type.size': { reason: 'x', value: size + 1 } });
  assert.equal(moved.summary.off, 2);
});

test('missing, hidden and ambiguous selectors are never measured', async () => {
  const report = await measure(spec(
    { name: 'None', selector: '.nope', box: { x: 0 } },
    { name: 'Hidden', selector: '.hidden', box: { x: 0 } },
    { name: 'Two', selector: '.twice', box: { x: 0 } }));
  assert.deepEqual(report.rows.map(({ name, status, actual }) => [name, status, actual]), [
    ['None', 'missing', '0 visible'], ['Hidden', 'missing', '0 visible'], ['Two', 'ambiguous', '2 visible']]);
});

test('a hidden breakpoint copy does not make a selector ambiguous', async () => {
  const report = await measure(spec({ name: 'Copy', selector: '.responsive', box: { x: 0 } }));
  assert.equal(report.rows[0].status, 'ok');
});

test('webfont that the page never loaded is off', async () => {
  const type = { family: 'Not Served', lineHeight: 20 };
  const report = await measure(spec({ name: 'Text', selector: '.missing-font', type }));
  assert.equal(row(report, 'type.family').status, 'ok');
  assert.deepEqual([row(report, 'type.webfont').status, row(report, 'type.webfont').actual], ['off', 'not loaded']);
  assert.deepEqual([row(report, 'type.lineHeight').status, row(report, 'type.lineHeight').actual], ['off', 'normal']);
  const system = await measure(spec({ name: 'Text', selector: '.missing-font', type: { family: 'Not Served', webfont: false } }));
  assert.equal(row(system, 'type.webfont'), undefined);
});

test('a weight the page never loaded is off, even if the family is', async () => {
  const type = { family: 'One Weight' };
  const report = await measure(spec(
    { name: 'Fake', selector: '.fake-bold', type }, { name: 'Regular', selector: '.real-regular', type }));
  const webfont = report.rows.filter(({ prop }) => prop === 'type.webfont');
  assert.deepEqual(webfont.map(({ name, status }) => [name, status]), [['Fake', 'off'], ['Regular', 'ok']]);
});

test('a font installed on this computer does not hide a missing font file', async () => {
  const text = (family, selector) => ({ name: family, selector, type: { family } });
  const report = await measure(spec(text('Dead File', '.dead-file'), text('No File', '.no-file'), text('Good File', '.good-file')));
  assert.deepEqual(report.rows.filter(({ prop }) => prop === 'type.webfont').map(({ name, actual, status }) => [name, actual, status]), [
    ['Dead File', 'only installed here', 'off'], ['No File', 'only installed here', 'off'], ['Good File', 'loaded', 'ok']]);
});

test('CLI says when the page it measured is another one', async () => {
  const file = join(dir, 'moved.json');
  await writeFile(file, JSON.stringify(spec({ name: 'Top', selector: '.top', box: { w: 1440 } })));
  const moved = await run('measure.mjs', `${site.url}/moved`, file);
  assert.match(moved.stderr, /redirected to http:\/\/127\.0\.0\.1:\d+\/page\.html/);
  assert.equal(JSON.parse(moved.stdout).summary.ok, 1);
  assert.equal((await run('measure.mjs', `${site.url}/page.html`, file)).stderr, '');
});

test('a color that cannot be compared is refused, in the spec and in accept', async () => {
  for (const color of ['var(--brand)', 'inherit', 'currentcolor', 'nope']) {
    await assert.rejects(measure(spec({ name: 'Title', selector: '.title', color })), /Title: invalid color/, color);
    await assert.rejects(measure(spec({ name: 'Title', selector: '.title', color: '#ff0000', accept: { color: { reason: 'x', value: color } } })),
      /Title: accept color: invalid color/, color);
  }
  const report = await measure(spec({ name: 'Title', selector: '.title', color: 'rgb(0 0 0 / 50%)' }));
  assert.equal(report.summary.off, 1);
});

test('an accepted text value must be text', async () => {
  await assert.rejects(measure(spec({ name: 'Title', selector: '.title', type: { family: 'Nope', webfont: false }, accept: { 'type.family': { reason: 'x', value: 80 } } })),
    /Title: accept type\.family: value must be text/);
  await assert.rejects(measure(spec({ name: 'Title', selector: '.title', color: '#ff0000', accept: { color: { reason: 'x', value: 80 } } })),
    /Title: accept color: value must be text/);
});

test('specs that would check nothing are rejected', async () => {
  const box = { name: 'Box', selector: '.box' };
  await assert.rejects(measure({ ...spec(box), width: 360 }), /spec is for 360, page is 1440/);
  await assert.rejects(measure(spec()), /no elements/);
  await assert.rejects(measure(spec(box)), /Box: nothing to measure/);
  await assert.rejects(measure(spec({ ...box, box: { width: 300 } })), /Box: unknown property box\.width/);
  await assert.rejects(measure(spec({ ...box, box: { w: 300 }, accept: { 'box.w': '' } })), /Box: accept box\.w needs a reason/);
  await assert.rejects(measure(spec({ ...box, box: { w: 300 }, accept: { 'box.h': 'x' } })), /Box: accept box\.h is not measured/);
  const accept = (value) => measure(spec({ ...box, box: { w: 290 }, accept: { 'box.w': value } }));
  await assert.rejects(accept({ value: 300 }), /Box: accept box\.w needs a reason/);
  await assert.rejects(accept({ reason: 'x' }), /Box: accept box\.w needs the value/);
  await assert.rejects(accept({ reason: 'x', value: '300' }), /Box: accept box\.w: value must be a number/);
  await assert.rejects(accept({ reason: 'x', value: 300, delta: 10 }), /Box: accept box\.w: unknown property delta/);
  await assert.rejects(measure(spec({ ...box, background: '#12' })), /Box: invalid color #12/);
});

test('CLI exits 1 on deviations and 0 when clean', async () => {
  const file = join(dir, 'spec.json');
  await writeFile(file, JSON.stringify(spec({ name: 'Box', selector: '.box', box: { w: 200 } })));
  const off = await run('measure.mjs', `${site.url}/measure.html`, file);
  assert.equal(off.code, 1);
  assert.equal(JSON.parse(off.stdout).summary.off, 1);
  await writeFile(file, JSON.stringify(spec({ name: 'Box', selector: '.box', box: { w: 300 } })));
  assert.equal((await run('measure.mjs', `${site.url}/measure.html`, file)).code, 0);
});

test('CLI --md prints a table', async () => {
  const file = join(dir, 'md.json');
  await writeFile(file, JSON.stringify(spec({ name: 'Box | main', selector: '.box', box: { w: 300, h: 70 }, accept: { 'box.h': { reason: 'longer copy', value: 80 } } })));
  const { code, stdout, stderr } = await run('measure.mjs', `${site.url}/measure.html`, file, '--md');
  assert.equal(code, 0, stderr);
  assert.ok(stdout.includes('| Element | Property | Figma | Page | Delta | Status |\n| --- | --- | --- | --- | --- | --- |\n'), stdout);
  assert.ok(stdout.includes('| Box \\| main | box.w | 300 | 300 | 0 | ok |'), stdout);
  assert.ok(stdout.includes('| Box \\| main | box.h | 70 | 80 | 10 | accepted: longer copy |'), stdout);
  assert.equal(stderr, '');
});

test('CLI fails when an accepted deviation changed, and prints the notes', async () => {
  const file = join(dir, 'accept.json');
  const write = (accept) => writeFile(file, JSON.stringify(spec({ name: 'Box', selector: '.box', box: { h: 70 }, accept: { 'box.h': accept } })));
  await write({ reason: 'longer copy', value: 75 });
  const changed = await run('measure.mjs', `${site.url}/measure.html`, file, '--md');
  assert.equal(changed.code, 1);
  assert.ok(changed.stdout.includes('| 10 | off: accepted at 75, changed since (longer copy) |'), changed.stdout);
  await write('longer copy');
  const old = await run('measure.mjs', `${site.url}/measure.html`, file, '--md');
  assert.equal(old.code, 0);
  assert.match(old.stderr, /Box box\.h: any value is accepted: add "value": 80/);
});

test('a key the tool does not know is refused, not ignored', async () => {
  const known = { name: 'Title', selector: '.title', type: { size: 56 } };
  for (const key of ['colour', 'radius', 'padding', 'Box']) {
    await assert.rejects(measure(spec({ ...known, [key]: 1 })), new RegExp(`Title: unknown property ${key}`));
  }
  await assert.rejects(measure({ ...spec(known), tolerence: 5 }), /spec: unknown property tolerence/);
});
