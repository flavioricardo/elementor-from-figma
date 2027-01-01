// Drives headless Chrome over the DevTools Protocol, with no npm packages.
// Needs Node 22+ (built-in WebSocket) and Chrome; set CHROME if it is not found.
//
// Why not `chrome --headless --window-size=360,...`: Chrome has a minimum window
// width (500px on Windows), so the page is laid out wider and the image is
// cropped to 360. Device metrics emulation gives the real 360px layout.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const LOAD_TIMEOUT = 30_000;
const SETTLE_TIMEOUT = 15_000;
export const MAX_HEIGHT = 16_384; // Chrome's texture limit: taller captures come out wrong.

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const onPath = ['google-chrome', 'chromium', 'chromium-browser']
    .flatMap((name) => (process.env.PATH ?? '').split(delimiter).map((dir) => join(dir, name)));
  const found = [...onPath,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((path) => existsSync(path));
  if (!found) throw new Error('Chrome not found; set CHROME=/path/to/chrome');
  return found;
}

function withTimeout(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms / 1000}s waiting for ${what}`)), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/** Starts Chrome with a throwaway profile. Resolves to { port, stop }. */
async function launch() {
  const profile = await mkdtemp(join(tmpdir(), 'figma-fidelity-'));
  const child = spawn(findChrome(), ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    ...(process.env.CI === 'true' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((resolve) => child.once('close', resolve));
  const stop = async () => {
    child.kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
  };
  try {
    const port = await withTimeout(new Promise((resolve, reject) => {
      let log = '';
      child.stderr.on('data', (data) => {
        log += data;
        const match = /ws:\/\/[^:\s]+:(\d+)\//.exec(log);
        if (match) resolve(Number(match[1]));
      });
      child.once('error', reject);
      child.once('close', () => reject(new Error(`Chrome exited before it was ready: ${log.slice(-500)}`)));
    }), LOAD_TIMEOUT, 'Chrome to start');
    return { port, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** Opens a tab and a protocol connection to it: { send, on, close }. */
export async function connect(port) {
  // A new tab, because the initial one may not be listed yet right after launch.
  const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const socket = new WebSocket((await response.json()).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('cannot connect to Chrome')); });
  const pending = new Map(), listeners = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return listeners.get(message.method)?.(message.params);
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  };
  socket.onclose = () => { for (const { reject } of pending.values()) reject(new Error('Chrome closed the connection')); };
  return {
    send: (method, params = {}) => new Promise((resolve, reject) => {
      pending.set(++lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params }));
    }),
    on: (method, listener) => listeners.set(method, listener),
    close: () => socket.close(),
  };
}

// Runs in the page: scrolls through it, then waits for images, backgrounds, fonts
// and entrance animations, so a capture never shows a half-loaded page. Returns the
// addresses of the visible images that failed to load.
async function settle() {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
    scrollTo({ top: y, behavior: 'instant' });
    await frame();
  }
  scrollTo({ top: 0, behavior: 'instant' });
  await frame();
  await Promise.all([...document.images].map((image) => {
    image.loading = 'eager';
    return image.complete || new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }));
  // Elementor turns on the backgrounds further down only during the scroll above,
  // and document.images does not list them.
  const backgrounds = new Set([...document.querySelectorAll('*')]
    .filter((element) => element.getClientRects().length)
    .flatMap((element) => [null, '::before', '::after'].map((pseudo) => getComputedStyle(element, pseudo).backgroundImage))
    .flatMap((value) => [...value.matchAll(/url\("((?:[^"\\]|\\.)+)"\)/g)].map((match) => match[1].replace(/\\(.)/g, '$1'))));
  const failed = new Set([...document.images]
    .filter((image) => image.currentSrc && image.complete && !image.naturalWidth && image.getClientRects().length)
    .map((image) => image.currentSrc));
  await Promise.all([...backgrounds].map((source) => new Promise((resolve) => {
    Object.assign(new Image(), { onload: resolve, onerror: () => { failed.add(source); resolve(); }, src: source });
  })));
  await document.fonts.ready;
  await Promise.all(document.getAnimations()
    .filter((animation) => animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime))
    .map((animation) => animation.finished.catch(() => {})));
  return [...failed];
}

/**
 * Opens a URL at an exact layout width and waits until it is fully rendered.
 * Throws if the page cannot be loaded or is laid out at another width.
 * Page: { url, notes, overflow, evaluate(expression), screenshot(file, height?), close() }
 * `notes` lists what the reader must know: a redirect, images that did not load.
 */
export async function openPage(url, { width, height = 900, loadTimeout = LOAD_TIMEOUT }) {
  const chrome = await launch();
  let session;
  const close = async () => { session?.close(); await chrome.stop(); };
  try {
    session = await connect(chrome.port);
    const { send, on } = session;
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };

    // The last document of each frame: a page can redirect after it has loaded.
    const documents = new Map();
    on('Network.responseReceived', ({ type, response, frameId }) => { if (type === 'Document') documents.set(frameId, response); });
    await send('Page.enable');
    await send('Network.enable');
    await send('Security.setIgnoreCertificateErrors', { ignore: true }); // local sites use self-signed certificates
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });

    const loaded = new Promise((resolve) => on('Page.loadEventFired', resolve));
    // Page.navigate itself waits for the first bytes of the response.
    const mainFrame = await withTimeout(send('Page.navigate', { url }).then(async ({ errorText, frameId }) => {
      if (errorText) throw new Error(`${url}: ${errorText}`);
      await loaded;
      return frameId;
    }), loadTimeout, `${url} to load`);
    const refuseErrorPage = () => {
      const { status, url: address } = documents.get(mainFrame) ?? {};
      if (status >= 400) throw new Error(`${address}: HTTP ${status}`);
    };
    refuseErrorPage();

    // Not innerWidth: on mobile it grows with content that overflows sideways,
    // which is a defect of the page to report, not a wrong layout width.
    const laidOut = await evaluate('document.documentElement.clientWidth');
    if (laidOut !== width) {
      throw new Error(`${url}: asked ${width}, page laid out at ${laidOut} (is <meta name="viewport"> missing?)`);
    }
    const failed = await withTimeout(evaluate(`(${settle})()`), SETTLE_TIMEOUT, 'images, backgrounds, fonts and animations');

    const finalUrl = await evaluate('location.href');
    refuseErrorPage();

    return {
      url: finalUrl,
      notes: [
        ...(finalUrl === new URL(url).href ? [] : [`redirected to ${finalUrl}`]),
        ...(failed.length ? [`${failed.length} image${failed.length > 1 ? 's' : ''} did not load: ${failed.join(' ')}`] : []),
      ],
      overflow: await evaluate('document.documentElement.scrollWidth') - width,
      evaluate,
      /** Saves a PNG of the whole page, or of its first `clipHeight` pixels. */
      async screenshot(file, clipHeight) {
        const full = Math.ceil((await send('Page.getLayoutMetrics')).cssContentSize.height);
        const tall = clipHeight ?? full;
        if (tall > MAX_HEIGHT) throw new Error(`page is ${tall}px tall; Chrome captures up to ${MAX_HEIGHT}px, so pass a height`);
        const { data } = await send('Page.captureScreenshot', {
          format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: tall, scale: 1 } });
        await writeFile(file, Buffer.from(data, 'base64'));
        return { width, height: tall };
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
