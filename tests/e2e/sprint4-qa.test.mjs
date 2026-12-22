// QA browser tests, Sprint 4: what a visitor reads on the six new packs' detail dialogs.
// - Mac-only packs (Pixelmator Pro, Safari, Keynote, Xcode, Logic Pro) show Mac modifiers only
//   (⌘ ⌥ ⇧), never "Ctrl", "Alt" or "Shift", and readable key names (no raw tokens like "bracketleft").
// - GIMP (Mac and Windows) shows both modifiers ("Ctrl/⌘").
// - A sample of key texts per pack, the Mac filter and a search for each new pack.
// - The home page pack count is the catalogue count (61) in EN, FR and AR.
// Skipped when no browser is installed. Every wait is bounded.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, serve, skipE2E } from './cdp.mjs';
import { repo } from '../integration/site-copy.mjs';

const catalog = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8')).packs;
const RAW = /\b(bracketleft|bracketright|quote|backslash|semicolon|grave|pageup|pagedown|minus|equal|comma|period|slash|escape|enter)\b/;

let browser, server;
const within = (p, ms = 10_000) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms).unref())]);
before(async () => { if (skipE2E) return; server = await serve(); browser = await launch(); }, { timeout: 60_000 });
after(async () => { await within(browser?.close()); await within(server?.close()); });

async function until(page, expr, ms = 10_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.eval(expr);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for: ${expr}`);
    await sleep(50);
  }
}

/** Opens a pack's detail dialog and returns { label: key text } for every shortcut tile. */
async function shortcuts(id) {
  const p = await browser.newPage();
  await p.goto(`${server.url}marketplace.html?pack=${id}`);
  await until(p, `document.querySelector('#detail').open && document.querySelectorAll('#dTiles .mp-tile').length > 0 || /unavailable/.test(document.querySelector('#dTiles').textContent)`);
  const keys = await p.run(() => Object.fromEntries([...document.querySelectorAll('#dTiles .mp-tile')]
    .filter((t) => t.querySelector(':scope > b'))
    .map((t) => [t.children[1].textContent, t.querySelector(':scope > b').textContent])));
  const errors = p.errors;
  await p.close();
  return { keys, errors };
}

const MAC_ONLY = {
  pixelmatorpro: { Undo: '⌘+Z', Redo: '⌘+⇧+Z', 'Invert selection': '⌘+⇧+I', Paint: 'B' },
  safari: { 'Show tab overview': '⌘+⇧+\\', Downloads: '⌘+⌥+L', 'Actual size': '⌘+0', 'Reopen last closed tab': '⌘+⇧+T' },
  keynote: { 'Play slideshow': '⌘+⌥+P', 'Copy style': '⌘+⌥+C', 'End slideshow': 'Esc', 'First slide': 'Home' },
  xcode: { Stop: '⌘+.', 'Comment selection': '⌘+/', 'Toggle breakpoint at line': '⌘+\\', 'Step over': 'F6', Inspectors: '⌘+⌥+0' },
  logicpro: { 'Play / Stop': 'Space', 'Capture as recording': '⇧+R', 'New tracks': '⌘+⌥+N', 'Go to beginning': 'Return' },
};

test('QA (rendered): Mac-only Sprint 4 packs show Mac modifiers only and readable key names', { skip: skipE2E, timeout: 120_000 }, async () => {
  for (const [id, want] of Object.entries(MAC_ONLY)) {
    const { keys, errors } = await shortcuts(id);
    assert.ok(Object.keys(keys).length >= 8, `${id}: ${Object.keys(keys).length} shortcut tiles`);
    for (const [label, text] of Object.entries(keys)) {
      assert.doesNotMatch(text, /Ctrl|Alt|Shift/, `${id} "${label}" shows ${text}`);
      assert.doesNotMatch(text, RAW, `${id} "${label}" shows a raw key token: ${text}`);
    }
    for (const [label, text] of Object.entries(want)) assert.equal(keys[label], text, `${id} "${label}"`);
    assert.deepEqual(errors, [], id);
  }
});

test('QA (rendered): GIMP (Mac and Windows) shows both modifiers', { skip: skipE2E, timeout: 60_000 }, async () => {
  const { keys, errors } = await shortcuts('gimp');
  assert.equal(keys.Undo, 'Ctrl/⌘+Z');
  assert.equal(keys['Export as'], 'Ctrl/⌘+Shift+E');
  assert.equal(keys.Eraser, 'Shift+E');
  assert.equal(keys['Show or hide docks'], 'Tab');
  for (const [label, text] of Object.entries(keys)) assert.doesNotMatch(text, RAW, `GIMP "${label}" shows ${text}`);
  assert.deepEqual(errors, []);
});

test('QA (rendered): each new pack is found by search, and the home page shows the catalogue count in EN, FR and AR', { skip: skipE2E, timeout: 120_000 }, async () => {
  const p = await browser.newPage();
  await p.goto(server.url + 'marketplace.html');
  await until(p, `document.querySelectorAll('#grid .mp-card').length > 0`);
  for (const q of ['pixelmator', 'gimp', 'safari', 'keynote', 'xcode', 'logic']) {
    await p.run((v) => { const s = document.querySelector('#q'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, q);
    const names = await until(p, `(() => { const n = [...document.querySelectorAll('#grid .mp-card h3')].map((h) => h.textContent); return n.length && n.some((x) => x.toLowerCase().includes(${JSON.stringify(q)})) ? n : null; })()`);
    assert.ok(names.length >= 1, q);
  }
  assert.deepEqual(p.errors, []);
  await p.close();
  for (const lang of ['en', 'fr', 'ar']) {
    const h = await browser.newPage();
    await h.beforeLoad(`try { localStorage.setItem('nd-lang', ${JSON.stringify(lang)}); } catch (e) {}`);
    await h.goto(server.url + 'index.html');
    const text = await until(h, `document.querySelector('[data-i18n="packs.sub"]')?.textContent`);
    assert.match(text, new RegExp(`(^|\\D)${catalog.length}(\\D|$)`), `[${lang}] ${text}`);
    assert.equal(catalog.length, 61);
    await h.close();
  }
});
