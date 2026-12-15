import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const at = (file) => new URL(`../${file}`, import.meta.url);
const readme = () => readFileSync(at('README.md'), 'utf8');

test('README links point at files and anchors that exist', () => {
  const links = [...readme().matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map(([, markdown, html]) => markdown ?? html)
    .filter((link) => !/^https?:/.test(link));
  assert.ok(links.length > 10);
  for (const link of links) {
    const [file, anchor] = link.split('#');
    if (file) assert.ok(existsSync(at(file)), link);
    if (file && anchor) assert.ok(readFileSync(at(file), 'utf8').includes(`<a id="${anchor}"></a>`), link);
  }
});

test('README promises only what was measured', () => {
  assert.doesNotMatch(readme(), /pixel[- ]perfect/i);
  const results = ['desktop', 'mobile'].map((name) => readFileSync(at(`demo/results/${name}.md`), 'utf8').split('\n'));
  const quoted = readme().split('\n').filter((line) => /\| (ok|off|accepted[^|]*) \|$/.test(line));
  assert.ok(quoted.length >= 6);
  for (const line of quoted) assert.ok(results.some((lines) => lines.includes(line)), line);
  for (const lines of results) assert.ok(readme().includes(`${lines[0].match(/(\d+) ok/)[1]} values`), lines[0]);
});

test('README names the plugin as it is published', () => {
  const { name } = JSON.parse(readFileSync(at('.claude-plugin/plugin.json'), 'utf8'));
  const market = JSON.parse(readFileSync(at('.claude-plugin/marketplace.json'), 'utf8'));
  assert.ok(readme().includes(`claude plugin marketplace add flavioricardo/${name}`));
  assert.ok(readme().includes(`claude plugin install ${name}@${market.name}`));
  assert.ok(readme().includes(`npx skills add flavioricardo/${name}`));
});
