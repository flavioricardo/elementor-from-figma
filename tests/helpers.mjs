import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const scripts = fileURLToPath(new URL('../skills/elementor-from-figma/scripts/', import.meta.url));
const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));

/** Serves tests/fixtures; /moved redirects to page.html, /slow.svg answers after 300 ms and /silent never does. */
export async function serve() {
  const server = createServer(async (request, response) => {
    if (request.url === '/silent') return;
    if (request.url === '/moved') return response.writeHead(302, { location: '/page.html' }).end();
    if (request.url.split('?')[0] === '/slow.svg') {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return response.writeHead(200, { 'content-type': 'image/svg+xml' })
        .end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="red"/></svg>');
    }
    try {
      const body = await readFile(join(fixtures, request.url.slice(1)));
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/html' }).end('<p>Not found</p>');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }) };
}

/** Runs a bundled script with node and collects its output. */
export function run(script, ...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(scripts, script), ...args]);
    let stdout = '', stderr = '';
    child.stdout.on('data', (data) => { stdout += data; });
    child.stderr.on('data', (data) => { stderr += data; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}
