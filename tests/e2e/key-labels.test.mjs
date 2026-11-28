// Sprint 3 fix loop 1, DEF-3: the marketplace detail dialog shows shortcut keys as people read
// them. Key tokens such as "bracketleft" or "quote" become "[" and "'". A Mac-only pack shows Mac
// modifiers (⌘ ⌥ ⇧), a Windows-only pack shows Ctrl, Alt and Shift, and a pack for both shows
// Ctrl/⌘, Alt/⌥ and Shift. The text is set with textContent, so it is never parsed as markup.
// Skipped when no browser is installed. Every wait is bounded.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, serve, skipE2E } from './cdp.mjs';
import { repo } from '../integration/site-copy.mjs';

const catalog = JSON.parse(readFileSync(join(repo, 'catalog.json'), 'utf8')).packs;
const RAW = /\b(bracketleft|bracketright|quote|backslash|semicolon|grave|pageup|pagedown|minus|equal|comma|period|slash|escape)\b/;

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

test('DEF-3 (rendered): Mac-only packs show Mac modifiers and friendly key names', { skip: skipE2E, timeout: 60_000 }, async () => {
  const { keys, errors } = await shortcuts('finalcutpro');
  assert.equal(keys['Trim start'], '⌥+[');
  assert.equal(keys['Trim end'], '⌥+]');
  assert.equal(keys['Blade at playhead'], '⌘+B');
  assert.equal(keys.Redo, '⌘+⇧+Z');
  for (const [label, text] of Object.entries(keys)) {
    assert.doesNotMatch(text, /Ctrl|Alt|Shift/, `${label}: ${text}`);
    assert.doesNotMatch(text, RAW, `${label}: ${text}`);
  }
  assert.deepEqual(errors, []);
});

test('DEF-3 (rendered): packs for both platforms keep Ctrl/⌘ and show symbols, not key tokens', { skip: skipE2E, timeout: 60_000 }, async () => {
  const { keys, errors } = await shortcuts('lightroomclassic');
  assert.equal(keys['Virtual copy'], "Ctrl/⌘+'");
  assert.equal(keys['Rotate left'], 'Ctrl/⌘+[');
  assert.equal(keys['Before and after'], '\\');
  assert.equal(keys['Copy develop settings'], 'Ctrl/⌘+Shift+C');
  assert.deepEqual(errors, []);
});

test('DEF-3 (rendered): Windows-only packs show Ctrl, Alt and Shift', { skip: skipE2E, timeout: 60_000 }, async () => {
  const { keys, errors } = await shortcuts('excel');
  assert.equal(keys.AutoSum, 'Alt+=');
  assert.equal(keys['Insert cells'], 'Ctrl+Shift+=');
  assert.equal(keys['Select column'], 'Ctrl+Space');
  for (const text of Object.values(keys)) assert.doesNotMatch(text, /⌘|⌥|⇧/);
  assert.deepEqual(errors, []);
});

test('DEF-3 (rendered): no pack in the catalogue shows a raw key token, and Mac-only packs never show Ctrl', { skip: skipE2E, timeout: 300_000 }, async () => {
  for (const pack of catalog) {
    const { keys, errors } = await shortcuts(pack.id);
    for (const [label, text] of Object.entries(keys)) {
      assert.doesNotMatch(text, RAW, `${pack.id} "${label}": ${text}`);
      if (pack.platforms.length === 1 && pack.platforms[0] === 'mac') assert.doesNotMatch(text, /Ctrl|Alt|Shift/, `${pack.id} "${label}": ${text}`);
    }
    assert.deepEqual(errors, [], pack.id);
  }
});

test('Sprint 4 fix loop 1, DEF-5 (rendered): Mac-only packs label the enter token "Return"; other packs keep "Enter"; the key sent is unchanged', { skip: skipE2E, timeout: 60_000 }, async () => {
  const pack = (id) => JSON.parse(readFileSync(join(repo, 'packs', `${id}.nitrohub-pack.json`), 'utf8'));
  // The pack file still sends the same key token; only the label differs.
  assert.deepEqual(pack('logicpro').items.flatMap((i) => i.items ?? [i]).find((i) => i.label === 'Go to beginning').keys, { mods: [], key: 'enter' });
  const logic = await shortcuts('logicpro');
  assert.equal(logic.keys['Go to beginning'], 'Return');
  for (const text of Object.values(logic.keys)) assert.doesNotMatch(text, /Enter/);
  const figma = await shortcuts('figma'); // Mac and Windows
  assert.equal(figma.keys.Present, 'Ctrl/⌘+Alt/⌥+Enter');
  const outlook = await shortcuts('outlook'); // Windows only
  assert.equal(outlook.keys.Send, 'Ctrl+Enter');
  assert.deepEqual([...logic.errors, ...figma.errors, ...outlook.errors], []);
});
