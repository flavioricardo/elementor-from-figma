// Measures the built page against the Figma specs and writes demo/results.
// Usage: node make-results.mjs http://your-site.local/
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from '../../skills/figma-elementor-fidelity/scripts/cdp.mjs';

const url = process.argv[2];
if (!url) throw new Error('usage: node make-results.mjs <url>');
const path = (file) => fileURLToPath(new URL(file, import.meta.url));
const script = (file) => path(`../../skills/figma-elementor-fidelity/scripts/${file}`);
const result = (file) => path(`../results/${file}`);
const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1e8 });
// macOS and many Linux systems only have python3.
const python = spawnSync('python', ['--version']).status === 0 ? 'python' : 'python3';
mkdirSync(result('.'), { recursive: true });

for (const [name, width] of [['desktop', 1440], ['mobile', 360]]) {
  const shots = mkdtempSync(join(tmpdir(), 'demo-results-'));
  execFileSync(process.execPath, [script('shoot.mjs'), shots, url, `${width}`]);
  copyFileSync(join(shots, readdirSync(shots)[0]), result(`${name}.png`));
  rmSync(shots, { recursive: true });

  const report = node(script('measure.mjs'), url, path(`../specs/${name}.json`), '--md');
  if (!report.stdout) throw new Error(report.stderr);
  writeFileSync(result(`${name}.md`), report.stdout);
  if (report.status) process.exitCode = 1;

  execFileSync(python, [script('compare-frame.py'), path(`../figma/${name}.png`), result(`${name}.png`), result(`compare-${name}.png`)]);
}

// 1024 and 768 have no Figma frame: only overflow and accessibility count there.
const checks = [];
for (const width of [1440, 1024, 768, 360]) {
  const page = await openPage(url, { width });
  const { counts, issues } = await page.evaluate(readFileSync(script('a11y-audit.js'), 'utf8'));
  checks.push({ width, horizontalOverflow: page.overflow, accessibility: { counts, issues } });
  if (page.overflow > 0 || issues.length) process.exitCode = 1;
  await page.close();
}
writeFileSync(result('a11y.json'), `${JSON.stringify(checks, null, 2)}\n`);
