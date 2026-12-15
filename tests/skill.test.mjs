import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const skill = join(root, 'skills/figma-elementor-fidelity');
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const json = (file) => JSON.parse(read(join(root, file)));
const files = readdirSync(skill, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && !entry.parentPath.includes('__pycache__'))
  .map((entry) => join(entry.parentPath, entry.name));
const markdown = files.filter((file) => file.endsWith('.md'));
const skillMd = read(join(skill, 'SKILL.md'));
const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(skillMd)[1];

/** Reads a top-level key; folded (`>-`) values come back as one line. */
function field(key) {
  const match = new RegExp(`^${key}:[ ]*(.*(?:\\n[ ]+.*)*)`, 'm').exec(frontmatter);
  return match?.[1].replace(/^>-?\s*/, '').replace(/\s+/g, ' ').trim();
}

test('frontmatter', () => {
  assert.equal(field('name'), 'figma-elementor-fidelity');
  assert.ok(field('description'));
  assert.ok(field('description').length <= 1024, `${field('description').length} characters`);
  assert.equal(field('model'), undefined);
});

test('versions match', () => {
  const version = json('.claude-plugin/plugin.json').version;
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].version, version);
  assert.equal(/^ {2}version: "?([\d.]+)"?$/m.exec(frontmatter)?.[1], version);
  assert.equal(/^## \[?([\d.]+)/m.exec(read(join(root, 'CHANGELOG.md')))?.[1], version);
});

test('no personal conventions', () => {
  for (const file of files) {
    assert.doesNotMatch(read(file), /closing-loops|pendência|a fornecer|\bpp-[a-z]|STATE\.md/i, file);
  }
});

test('bundled scripts table lists every script', () => {
  const table = skillMd.split('## Bundled scripts')[1].split('\n## ')[0];
  const listed = [...table.matchAll(/^\| `([\w-]+\.\w+)/gm)].map((match) => match[1]).sort();
  const actual = readdirSync(join(skill, 'scripts')).filter((name) => name !== '__pycache__').sort();
  assert.deepEqual(listed, actual);
});

test('referenced files exist', () => {
  for (const file of markdown) {
    for (const [path] of read(file).matchAll(/\b(?:references|scripts)\/[\w-]+\.\w+/g)) {
      assert.ok(existsSync(join(skill, path)), `${file} points to missing ${path}`);
    }
  }
});
