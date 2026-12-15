import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { scripts, serve } from './helpers.mjs';

let site;
before(async () => { site = await serve(); });
after(() => site.close());

const warm = (...urls) => new Promise((resolve) => {
  execFile('bash', [join(scripts, 'warm.sh').replaceAll('\\', '/'), ...urls], (error, stdout) => resolve({ code: error?.code ?? 0, stdout }));
});

test('warm.sh fails if any page was not warmed, and still tries the rest', async () => {
  const good = `${site.url}/page.html`;
  assert.equal((await warm(good)).code, 0);
  for (const bad of ['http://127.0.0.1:1/', `${site.url}/missing`, `${good}?x=1`]) {
    const { code, stdout } = await warm(bad, good);
    assert.equal(code, 1, `${bad}: ${stdout}`);
    assert.match(stdout, /hit 2 200 /);
    assert.doesNotMatch(stdout, /redirect/);
  }
});

test('warm.sh does not count a redirect as warmed and says where it goes', async () => {
  const { code, stdout } = await warm(`${site.url}/moved`);
  assert.equal(code, 1, stdout);
  assert.ok(stdout.includes(`redirects to ${site.url}/page.html`), stdout);
});
