#!/usr/bin/env node
// Measures a page against a Figma spec (format: see measure-frame.js).
// Usage: node measure.mjs <url> <spec.json> [--md]
// Prints JSON, or a markdown table with --md. Exits 1 if anything is off,
// missing or ambiguous; deviations listed in `accept` do not fail the run while the
// page keeps the accepted value. Notes about `accept`, a redirect and images that did not load are reported on stderr.
import { readFile } from 'node:fs/promises';
import { openPage } from './cdp.mjs';

const args = process.argv.slice(2);
const [url, specFile] = args.filter((arg) => arg !== '--md');
if (!url || !specFile) {
  console.error('usage: node measure.mjs <url> <spec.json> [--md]');
  process.exit(1);
}

/** What the Status column says: the status, and why it is so. */
function explain({ status, reason, note }) {
  if (status === 'accepted') return `accepted: ${reason}`;
  return note ? `${status}: ${note}${reason ? ` (${reason})` : ''}` : status;
}

function markdown({ frame, width, rows, summary }) {
  const cell = (value) => String(value ?? '').replaceAll('|', '\\|');
  const lines = rows.map((row) => `| ${[row.name, row.prop, row.expected, row.actual, row.delta,
    explain(row)].map(cell).join(' | ')} |`);
  return [`**${frame}** at ${width}px: ${Object.entries(summary).map(([status, count]) => `${count} ${status}`).join(', ')}`, '',
    '| Element | Property | Figma | Page | Delta | Status |', '| --- | --- | --- | --- | --- | --- |', ...lines].join('\n');
}

let page;
try {
  const spec = JSON.parse(await readFile(specFile, 'utf8'));
  page = await openPage(url, { width: spec.width });
  for (const note of page.notes) console.error(note);
  await page.evaluate(await readFile(new URL('./measure-frame.js', import.meta.url), 'utf8'));
  const report = await page.evaluate(`measureFrame(${JSON.stringify(spec)})`);
  console.log(args.includes('--md') ? markdown(report) : JSON.stringify(report, null, 2));
  for (const { name, prop, note } of report.rows) if (note) console.error(`${name} ${prop}: ${note}`);
  const { off, missing, ambiguous } = report.summary;
  if (off + missing + ambiguous) process.exitCode = 1;
} catch (error) {
  console.error(`❌ ${error.message}`);
  process.exitCode = 1;
} finally {
  await page?.close();
}
