#!/usr/bin/env node
// Makes the texts of a page longer and reports what breaks (rules: see stretch-text.js).
// Usage: node stretch.mjs <out-dir> <url> [width...] [--grow 1.3] [--skip <selector>]
// Default widths: 1440 and 360. --grow 2 doubles the text. --skip leaves texts alone.
// Writes <out-dir>/<slug>-<width>-long.png: open it, since this does not judge looks.
// Exits 1 on any problem. Nothing is saved to the site.
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { MAX_HEIGHT, openPage } from './cdp.mjs';

function usage() {
  console.error('usage: node stretch.mjs <out-dir> <url> [width...] [--grow 1.3] [--skip <selector>]');
  process.exit(1);
}
let options;
try {
  options = parseArgs({ allowPositionals: true, options: { grow: { type: 'string', default: '1.3' }, skip: { type: 'string', default: '' } } });
} catch { usage(); }
const [outDir, url, ...widths] = options.positionals;
const grow = Number(options.values.grow);
if (!outDir || !url || !(grow > 1 && grow <= 10) || widths.some((width) => !/^\d+$/.test(width))) usage();

const slug = url.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
const count = (number) => `${number} text${number === 1 ? '' : 's'}`;

for (const width of (widths.length ? widths : ['1440', '360']).map(Number)) {
  let page;
  try {
    page = await openPage(url, { width });
    for (const note of page.notes) console.log(`   ${note}`);
    await page.evaluate(await readFile(new URL('./stretch-text.js', import.meta.url), 'utf8'));
    const report = await page.evaluate(`stretchText(${JSON.stringify({ grow, skip: options.values.skip })})`);
    if (!report.stretched) throw new Error('no text was made longer, so nothing was tested');
    const line = ({ problem, text, element, detail }) => `${width} ${problem}: "${text}" (${element}) ${detail}`;
    for (const problem of report.problems) console.log(`❌ ${line(problem)}`);
    for (const warning of report.warnings) console.log(`⚠️ ${line(warning)}`);
    console.log(`${report.problems.length ? '❌' : '✅'} ${width}: ${count(report.stretched)} made ${Math.round((grow - 1) * 100)}% longer, ${report.problems.length} broke`);
    if (report.kept.length) console.log(`   left alone (logo or --skip): ${report.kept.map((text) => `"${text}"`).join(', ')}`);
    if (report.moving) console.log(`   ${count(report.moving)} in an endless animation, not tested`);
    if (report.rewritten) console.log(`   ${count(report.rewritten)} put back by the page, not tested`);
    if (report.problems.length) process.exitCode = 1;
    await mkdir(outDir, { recursive: true });
    const file = join(outDir, `${slug}-${width}-long.png`);
    const tooTall = await page.evaluate('document.documentElement.scrollHeight') > MAX_HEIGHT;
    await page.screenshot(file, tooTall ? MAX_HEIGHT : undefined);
    console.log(`   open ${file}${tooTall ? ` (only the first ${MAX_HEIGHT}px)` : ''}`);
  } catch (error) {
    console.error(`❌ ${width}: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await page?.close();
  }
}
