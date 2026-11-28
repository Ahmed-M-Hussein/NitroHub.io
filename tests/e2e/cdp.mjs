// Test helper (QA, Sprint 1): a minimal browser driver for end-to-end tests with no dependency.
// It starts a static file server (node:http) and a locally installed Chromium-based browser
// (Edge or Chrome) in headless mode, and talks to it over the Chrome DevTools Protocol using
// Node's built-in WebSocket. When no browser is found the e2e tests are skipped, not failed.
// Set BROWSER_PATH to choose a browser, or NH_SKIP_E2E=1 to skip the browser tests.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, resolve, normalize } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { repo } from '../integration/site-copy.mjs';

const CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
];

export function findBrowser() {
  if (process.env.NH_SKIP_E2E === '1') return null;
  if (typeof WebSocket !== 'function') return null;
  if (process.env.BROWSER_PATH) return existsSync(process.env.BROWSER_PATH) ? process.env.BROWSER_PATH : null;
  return CANDIDATES.find((p) => existsSync(p)) ?? null;
}

/** Reason to skip the e2e tests, or false when a browser is available. */
export const skipE2E = findBrowser() ? false : 'no Chromium-based browser found (set BROWSER_PATH), or NH_SKIP_E2E=1';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webp': 'image/webp', '.ico': 'image/x-icon' };

/** Serves `dir` (falling back to the repository for files the copy does not have, such as assets). */
export async function serve(dir = repo) {
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    for (const base of [dir, repo]) {
      const file = resolve(base, '.' + normalize(path));
      if (!file.startsWith(resolve(base))) break;
      if (existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
        res.end(readFileSync(file));
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((ok) => server.close(ok)) };
}

/** Launches the browser and returns a CDP connection with newPage() and close(). */
export async function launch() {
  const exe = findBrowser();
  const profile = mkdtempSync(join(tmpdir(), 'nh-qa-browser-'));
  const proc = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    // Linux CI runners may block the Chromium sandbox; the test browser only loads local test pages.
    ...(process.platform === 'linux' && process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(50);
  // On Windows the browser can still hold the file open while it writes it (EBUSY): retry, and never
  // let the error escape, because a failed launch would leave the browser running and the test
  // process waiting on it until the outer timeout.
  const readPort = () => { try { return readFileSync(portFile, 'utf8').trim().split('\n'); } catch { return []; } };
  let lines = [];
  for (let i = 0; i < 50 && lines.length < 2; i++) { lines = existsSync(portFile) ? readPort() : []; if (lines.length < 2) await sleep(50); }
  if (lines.length < 2) { proc.kill(); throw new Error(`browser did not start: ${exe}`); }
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? fail(new Error(`${msg.error.message}`)) : ok(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  };
  // Every call is bounded (Sprint 2): a lost reply fails the test instead of hanging the run.
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); fail(new Error(`CDP ${method} timed out`)); }, 30_000);
    timer.unref?.();
    pending.set(n, { ok: (v) => { clearTimeout(timer); ok(v); }, fail: (e) => { clearTimeout(timer); fail(e); } });
    ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  async function newPage() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params) => send(method, params, sessionId);
    const once = (method, timeout = 15000) => new Promise((ok, fail) => {
      const timer = setTimeout(() => { listeners.delete(l); fail(new Error(`timeout waiting for ${method}`)); }, timeout);
      const l = (msg) => { if (msg.sessionId === sessionId && msg.method === method) { clearTimeout(timer); listeners.delete(l); ok(msg.params); } };
      listeners.add(l);
    });
    await s('Page.enable');
    await s('Runtime.enable');
    const external = [];
    const errors = [];
    // Uncaught exceptions and console.error calls on the page.
    listeners.add((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    const page = {
      external,
      errors,
      send: s,
      /** Answers every https:// request with a stub page and records its URL (no real network). */
      async stubExternal() {
        listeners.add((msg) => {
          if (msg.sessionId !== sessionId || msg.method !== 'Fetch.requestPaused') return;
          external.push(msg.params.request.url);
          s('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: Buffer.from('<!doctype html><title>external stub</title>').toString('base64') }).catch(() => {});
        });
        await s('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
      },
      async goto(url) { const loaded = once('Page.loadEventFired'); await s('Page.navigate', { url }); await loaded; },
      // CDP Runtime.evaluate of test-authored expressions inside the headless test page (not JS eval).
      async eval(expression) {
        const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(`page error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
        return r.result.value;
      },
      /** Runs a test-authored function in the page with JSON-serialisable arguments. */
      run(fn, ...args) { return page.eval(`(${fn})(...${JSON.stringify(args)})`); },
      async viewport(width, height = 800) { await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); },
      /** Runs before any page script on every navigation (for example to choose a language). */
      async beforeLoad(source) { await s('Page.addScriptToEvaluateOnNewDocument', { source }); },
      async key(key, shift = false) {
        const codes = { Tab: 9, Enter: 13, Escape: 27 };
        const base = { key, code: key, windowsVirtualKeyCode: codes[key], nativeVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0 };
        await s('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
        if (key === 'Enter') await s('Input.dispatchKeyEvent', { type: 'char', ...base, text: '\r' });
        await s('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      },
      /** A real mouse click at the centre of the first element matching the selector. */
      async click(selector) {
        const box = await page.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = el.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); return { x, y, w: r.width, h: r.height, covered: !!top && !el.contains(top) && !top.contains(el) ? top.outerHTML.slice(0, 120) : null }; })()`);
        if (!box || !box.w || !box.h) throw new Error(`not clickable: ${selector}`);
        if (box.covered) throw new Error(`${selector} is covered by ${box.covered}`);
        for (const type of ['mousePressed', 'mouseReleased']) await s('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      },
      /** Clicks and waits for the resulting navigation to finish loading. */
      async clickAndWait(selector) { const loaded = once('Page.loadEventFired'); await page.click(selector); await loaded; },
      close: () => send('Target.closeTarget', { targetId }).catch(() => {}),
    };
    return page;
  }

  async function close() {
    try { await send('Browser.close'); } catch { /* already closed */ }
    try { ws.close(); } catch { /* ignore */ }
    await new Promise((ok) => { if (proc.exitCode !== null) ok(); else { proc.once('exit', ok); setTimeout(() => { proc.kill(); ok(); }, 3000); } });
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { newPage, close };
}
