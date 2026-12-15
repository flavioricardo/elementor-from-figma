#!/usr/bin/env node
// Full-page screenshots at exact layout widths: the renderer of record
// (browser panes and emulators can be stuck at a wrong width or zoom).
// Usage: node shoot.mjs <out-dir> <url> [width[xheight]...]   default: 1440 360
// Writes <out-dir>/<slug>-<width>.png. Exits 1 if any capture fails.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { openPage } from './cdp.mjs';

const [outDir, url, ...sizes] = process.argv.slice(2);
if (!outDir || !url || sizes.some((size) => !/^\d+(x\d+)?$/.test(size))) {
  console.error('usage: node shoot.mjs <out-dir> <url> [width[xheight]...]');
  process.exit(1);
}
const slug = url.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

for (const size of sizes.length ? sizes : ['1440', '360']) {
  const [width, height] = size.split('x').map(Number);
  let page;
  try {
    page = await openPage(url, { width });
    await mkdir(outDir, { recursive: true });
    const file = join(outDir, `${slug}-${width}.png`);
    const image = await page.screenshot(file, height);
    console.log(`✅ ${file} ${image.width}x${image.height}`);
    if (page.url !== new URL(url).href) console.log(`   redirected to ${page.url}`);
    if (page.overflow > 0) console.log(`   page overflows sideways by ${page.overflow}px`);
  } catch (error) {
    console.error(`❌ ${width}: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await page?.close();
  }
}
